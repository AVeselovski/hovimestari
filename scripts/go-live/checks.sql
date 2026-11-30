-- scripts/go-live/checks.sql
--
-- Run on the production database before the restore, as the role that will
-- restore into it. Each check prints one line: OK or STOP, the check's
-- name, and what it found. Any STOP ends the file with an error and a
-- non-zero exit, and the restore must not run until the cause is fixed.
-- The last line, INFO, names the database's owner for the record.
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
present AS (
  SELECT (SELECT count(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace)
       + (SELECT count(*) FROM pg_proc WHERE pronamespace = 'public'::regnamespace)
       + (SELECT count(*) FROM pg_type WHERE typnamespace = 'public'::regnamespace) AS objects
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
    (8, 'extensions already present (plpgsql only)',
        (SELECT string_agg(extname, ', ' ORDER BY extname) FROM pg_extension),
        NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname <> 'plpgsql')),
    (9, 'schema drizzle (absent)',
        CASE WHEN EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'drizzle') THEN 'present' ELSE 'absent' END,
        NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'drizzle')),
    (10, 'objects in schema public (0)', (SELECT objects FROM present)::text,
        (SELECT objects FROM present) = 0)
)
SELECT string_agg(CASE WHEN ok THEN 'OK    ' ELSE 'STOP  ' END || name || ': ' || found, E'\n' ORDER BY pos)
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
