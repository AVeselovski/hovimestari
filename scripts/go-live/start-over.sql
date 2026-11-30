-- scripts/go-live/start-over.sql
--
-- Empties the production database again after a restore that worked but
-- moved the wrong thing: a wrong dump, a wrong address, an account without a
-- password. It drops only what the restore created: schema drizzle, every
-- table, view, sequence, function and type in schema public that no
-- extension owns, and the extensions pg_trgm and unaccent. Every other
-- extension stays, with its objects: Fly's Managed Postgres enables
-- plpgsql, pg_stat_monitor and pgaudit in every database, and they cannot be
-- disabled (docs.fly.io/mpg/extensions). Schema public itself stays, with
-- its owner and its grants, so the role keeps every right it had.
-- Afterwards checks.sql reads OK again and the restore can run again.
--
-- It refuses, changing nothing:
--   - unless `confirm` names the database it runs on
--   - when the database holds objects but not the app's tables, so it is
--     some other application's database
--   - when something it would drop belongs to a role it is not a member of
--
--   fly mpg connect <CLUSTER> --username fly-user --database fly-db \
--     -f scripts/go-live/start-over.sql -- -v confirm=fly-db
--
-- Every Managed Postgres database is called fly-db, so check the cluster id
-- first. Never run it on the laptop's database: that is the only copy.

\set ON_ERROR_STOP on
\set QUIET on
\set VERBOSITY terse
\if :{?confirm}
\else
DO $$ BEGIN RAISE EXCEPTION 'Name the database to empty: -v confirm=<database>. Nothing was changed.'; END $$;
\endif
SELECT set_config('go_live.confirm', :'confirm', false) AS confirm \gset

BEGIN;

SET LOCAL client_min_messages = warning;

DO $$
DECLARE
  kinds text[];
  names text[];
  owners oid[];
  foreign_owned text;
  i int;
BEGIN
  IF current_setting('go_live.confirm') <> current_database() THEN
    RAISE EXCEPTION 'This is database %, and confirm names %. Nothing was changed.',
      current_database(), current_setting('go_live.confirm');
  END IF;

  -- What the restore made, and only that: schema drizzle and everything in
  -- it, the objects in public that no extension owns, pg_trgm and unaccent.
  -- Read into arrays in full before anything is dropped. No temporary
  -- table, so the role needs no TEMP right.
  SELECT coalesce(array_agg(kind ORDER BY ord, name), '{}'), coalesce(array_agg(name ORDER BY ord, name), '{}'),
         coalesce(array_agg(owner ORDER BY ord, name), '{}')
    INTO kinds, names, owners
  FROM (
    SELECT 'schema', n.nspname::text, n.nspowner FROM pg_namespace n WHERE n.nspname = 'drizzle'
    UNION ALL
    SELECT CASE c.relkind WHEN 'v' THEN 'VIEW' WHEN 'm' THEN 'MATERIALIZED VIEW' WHEN 'S' THEN 'SEQUENCE'
                          WHEN 'f' THEN 'FOREIGN TABLE' ELSE 'TABLE' END,
           c.oid::regclass::text, c.relowner
    FROM pg_class c
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm', 'f', 'S')
      AND NOT EXISTS (SELECT 1 FROM pg_depend d
                      WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e')
    UNION ALL
    SELECT 'ROUTINE', p.oid::regprocedure::text, p.proowner
    FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND NOT EXISTS (SELECT 1 FROM pg_depend d
                      WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')
    UNION ALL
    SELECT 'TYPE', t.oid::regtype::text, t.typowner
    FROM pg_type t
    WHERE t.typnamespace = 'public'::regnamespace AND t.typrelid = 0
      AND NOT EXISTS (SELECT 1 FROM pg_type a WHERE a.typarray = t.oid)
      AND NOT EXISTS (SELECT 1 FROM pg_depend d
                      WHERE d.classid = 'pg_type'::regclass AND d.objid = t.oid AND d.deptype = 'e')
    UNION ALL
    SELECT 'EXTENSION', e.extname::text, e.extowner FROM pg_extension e WHERE e.extname IN ('pg_trgm', 'unaccent')
  ) made(kind, name, owner)
  -- Tables first: their indexes, constraints and owned sequences go with
  -- them. Then views, sequences, routines and types. The extensions last.
  CROSS JOIN LATERAL (SELECT CASE made.kind WHEN 'schema' THEN 0 WHEN 'TABLE' THEN 1 WHEN 'FOREIGN TABLE' THEN 1
                                            WHEN 'EXTENSION' THEN 3 ELSE 2 END AS ord) o;

  IF cardinality(names) > 0 AND to_regclass('public.food_portions') IS NULL THEN
    RAISE EXCEPTION 'Database % holds objects but not the app''s tables. It is not the app''s database. Nothing was changed.',
      current_database();
  END IF;

  SELECT string_agg(lower(k) || ' ' || n || ' (owner ' || pg_get_userbyid(o) || ')', ', ')
    INTO foreign_owned
  FROM unnest(kinds, names, owners) AS m(k, n, o) WHERE NOT pg_has_role(current_user, o, 'MEMBER');
  IF foreign_owned IS NOT NULL THEN
    RAISE EXCEPTION 'The role % does not own %, so it cannot drop them. Nothing was changed.', current_user, foreign_owned;
  END IF;

  FOR i IN 1 .. cardinality(names) LOOP
    IF kinds[i] = 'schema' THEN
      EXECUTE format('DROP SCHEMA IF EXISTS %I CASCADE', names[i]);
    ELSIF kinds[i] = 'EXTENSION' THEN
      -- Without CASCADE: nothing of another extension may go with it.
      EXECUTE format('DROP EXTENSION IF EXISTS %I', names[i]);
    ELSE
      EXECUTE format('DROP %s IF EXISTS %s CASCADE', kinds[i], names[i]);
    END IF;
  END LOOP;
END $$;

COMMIT;

\echo 'The database is empty again. Run checks.sql next, then the restore.'
