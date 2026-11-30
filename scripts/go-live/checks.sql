-- scripts/go-live/checks.sql
--
-- Run on the production database before the restore, as the role that will
-- restore into it. Each check prints one line: OK or STOP, the check's
-- name, and what it found. Any STOP ends the file with an error and a
-- non-zero exit, and the restore must not run until the cause is fixed.
-- Two INFO lines follow, for the record: the other extensions present and
-- the database's owner.
--
-- Fly's Managed Postgres enables plpgsql, pg_stat_monitor and pgaudit in
-- every database, and they cannot be disabled (docs.fly.io/mpg/extensions).
-- So other extensions are expected, and their objects in schema public do
-- not count against the database being empty. Only pg_trgm and unaccent,
-- which the restore creates, must not be there yet.
--
--   fly mpg connect <CLUSTER> --username fly-user --database fly-db -f scripts/go-live/checks.sql

\set ON_ERROR_STOP on
\set QUIET on

WITH ext AS (
  SELECT a.name, coalesce(v.trusted, false) AS trusted
  FROM pg_available_extensions a
  LEFT JOIN pg_available_extension_versions v ON v.name = a.name AND v.version = a.default_version
  WHERE a.name IN ('pg_trgm', 'unaccent')
),
-- What a restore would collide with: every table, view, sequence, function
-- and type in public that no extension owns. A row type or an array type
-- comes with its table or its type and is not counted again.
app_objects(name) AS (
  SELECT c.oid::regclass::text FROM pg_class c
  WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm', 'f', 'S')
    AND NOT EXISTS (SELECT 1 FROM pg_depend d
                    WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e')
  UNION ALL
  SELECT p.oid::regprocedure::text FROM pg_proc p
  WHERE p.pronamespace = 'public'::regnamespace
    AND NOT EXISTS (SELECT 1 FROM pg_depend d
                    WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')
  UNION ALL
  SELECT t.oid::regtype::text FROM pg_type t
  WHERE t.typnamespace = 'public'::regnamespace AND t.typrelid = 0
    AND NOT EXISTS (SELECT 1 FROM pg_type e WHERE e.typarray = t.oid)
    AND NOT EXISTS (SELECT 1 FROM pg_depend d
                    WHERE d.classid = 'pg_type'::regclass AND d.objid = t.oid AND d.deptype = 'e')
),
present AS (
  SELECT count(*) AS objects,
         coalesce(' (' || string_agg(name, ', ' ORDER BY name) FILTER (WHERE name IS NOT NULL) || ')', '') AS names
  FROM (SELECT name FROM app_objects ORDER BY name LIMIT 5) first_five
),
checks(pos, name, found, ok) AS (
  VALUES
    (1, 'server version', current_setting('server_version'),
        current_setting('server_version_num')::int / 10000 = 16),
    (2, 'server encoding', current_setting('server_encoding'),
        current_setting('server_encoding') = 'UTF8'),
    (3, 'collation fi-x-icu',
        CASE WHEN EXISTS (SELECT 1 FROM pg_collation WHERE collname = 'fi-x-icu') THEN 'present' ELSE 'missing' END,
        EXISTS (SELECT 1 FROM pg_collation WHERE collname = 'fi-x-icu')),
    (4, 'extension pg_trgm',
        coalesce((SELECT CASE WHEN trusted THEN 'available, trusted' ELSE 'available, not trusted' END
                  FROM ext WHERE name = 'pg_trgm'), 'not available'),
        coalesce((SELECT trusted FROM ext WHERE name = 'pg_trgm'), false)),
    (5, 'extension unaccent',
        coalesce((SELECT CASE WHEN trusted THEN 'available, trusted' ELSE 'available, not trusted' END
                  FROM ext WHERE name = 'unaccent'), 'not available'),
        coalesce((SELECT trusted FROM ext WHERE name = 'unaccent'), false)),
    (6, 'create in database ' || current_database() || ' as ' || current_user,
        CASE WHEN has_database_privilege(current_database(), 'CREATE') THEN 'allowed' ELSE 'refused' END,
        has_database_privilege(current_database(), 'CREATE')),
    (7, 'create in schema public as ' || current_user,
        CASE WHEN has_schema_privilege('public', 'CREATE') THEN 'allowed' ELSE 'refused' END,
        has_schema_privilege('public', 'CREATE')),
    (8, 'extensions pg_trgm and unaccent (not yet installed)',
        coalesce((SELECT 'installed: ' || string_agg(extname, ', ' ORDER BY extname) FROM pg_extension
                  WHERE extname IN ('pg_trgm', 'unaccent')), 'not installed'),
        NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname IN ('pg_trgm', 'unaccent'))),
    (9, 'schema drizzle (absent)',
        CASE WHEN EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'drizzle') THEN 'present' ELSE 'absent' END,
        NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'drizzle')),
    (10, 'objects of its own in schema public (0)',
        (SELECT count(*) FROM app_objects)::text || (SELECT names FROM present),
        NOT EXISTS (SELECT 1 FROM app_objects))
)
SELECT string_agg(CASE WHEN ok THEN 'OK    ' ELSE 'STOP  ' END || name || ': ' || found, E'\n' ORDER BY pos)
       || E'\nINFO  other extensions present: '
       || coalesce((SELECT string_agg(extname, ', ' ORDER BY extname) FROM pg_extension
                    WHERE extname NOT IN ('pg_trgm', 'unaccent')), 'none')
       || E'\nINFO  owner of database ' || current_database() || ': '
       || (SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname = current_database()) AS report,
       bool_and(ok) AS all_ok
FROM checks
\gset

\echo :report
\if :all_ok
\echo 'All checks read OK. The database is ready for the restore.'
\else
DO $$ BEGIN RAISE EXCEPTION 'A check above reads STOP. Do not restore until it reads OK.'; END $$;
\endif
