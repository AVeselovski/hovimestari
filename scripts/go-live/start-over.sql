-- scripts/go-live/start-over.sql
--
-- Empties the production database again after a restore that worked but
-- moved the wrong thing: a wrong dump, a wrong address, an account without a
-- password. It drops schema drizzle, every table, view, sequence, function
-- and type in schema public, and every extension but plpgsql. Schema public
-- itself stays, with its owner and its grants, so the role keeps every right
-- it had. Afterwards checks.sql reads OK again and the restore can run again.
--
-- It refuses unless `confirm` names the database it runs on, so it cannot
-- empty a database by accident:
--
--   fly mpg connect <CLUSTER> --username fly-user --database fly-db \
--     -f scripts/go-live/start-over.sql -- -v confirm=fly-db
--
-- Never run it on the laptop's database: that is the only copy of the data.

\set ON_ERROR_STOP on
\set QUIET on
\if :{?confirm}
\else
DO $$ BEGIN RAISE EXCEPTION 'Name the database to empty: -v confirm=<database>. Nothing was changed.'; END $$;
\endif
SELECT set_config('go_live.confirm', :'confirm', false) AS confirm \gset

BEGIN;

SET LOCAL client_min_messages = warning;

DO $$
DECLARE stmt text;
BEGIN
  IF current_setting('go_live.confirm') <> current_database() THEN
    RAISE EXCEPTION 'This is database %, and confirm names %. Nothing was changed.',
      current_database(), current_setting('go_live.confirm');
  END IF;

  DROP SCHEMA IF EXISTS drizzle CASCADE;

  -- Each list is read in full before anything in it is dropped. Tables come
  -- first: their indexes, constraints and owned sequences go with them.
  FOREACH stmt IN ARRAY ARRAY(
    SELECT format('DROP TABLE IF EXISTS %s CASCADE', c.oid::regclass)
    FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
  ) LOOP
    EXECUTE stmt;
  END LOOP;

  -- Then what is left that no extension owns: views, sequences, functions, types.
  FOREACH stmt IN ARRAY ARRAY(
    SELECT format('DROP %s IF EXISTS %s CASCADE',
             CASE c.relkind WHEN 'v' THEN 'VIEW' WHEN 'm' THEN 'MATERIALIZED VIEW' ELSE 'SEQUENCE' END, c.oid::regclass)
    FROM pg_class c
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('v', 'm', 'S')
      AND NOT EXISTS (SELECT 1 FROM pg_depend d
                      WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e')
  ) || ARRAY(
    SELECT format('DROP ROUTINE IF EXISTS %s CASCADE', p.oid::regprocedure)
    FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND NOT EXISTS (SELECT 1 FROM pg_depend d
                      WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')
  ) || ARRAY(
    SELECT format('DROP TYPE IF EXISTS %s CASCADE', t.oid::regtype)
    FROM pg_type t
    WHERE t.typnamespace = 'public'::regnamespace AND t.typtype IN ('e', 'd', 'r')
      AND NOT EXISTS (SELECT 1 FROM pg_depend d
                      WHERE d.classid = 'pg_type'::regclass AND d.objid = t.oid AND d.deptype = 'e')
  ) LOOP
    EXECUTE stmt;
  END LOOP;

  -- Last the extensions the restore created, with everything in them.
  FOREACH stmt IN ARRAY ARRAY(
    SELECT format('DROP EXTENSION IF EXISTS %I CASCADE', extname) FROM pg_extension WHERE extname <> 'plpgsql'
  ) LOOP
    EXECUTE stmt;
  END LOOP;
END $$;

COMMIT;

\echo 'The database is empty again. Run checks.sql next, then the restore.'
