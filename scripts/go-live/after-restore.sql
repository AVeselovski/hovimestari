-- scripts/go-live/after-restore.sql
--
-- Run once on the production database, right after the restore. It keeps one
-- account and removes what must not go live:
--   - every other account, with all of its rows (they go by cascade)
--   - every session (refresh_tokens) and every password reset link
--   - every assistant connection, with its recorded changes
--   - the entries waiting in the undo buffer (removed_entries)
-- and gives the kept account the address it signs in with on the live app,
-- trimmed and lower-cased. Pass the same address twice to keep it.
--
--   fly mpg connect <CLUSTER> --username fly-user --database fly-db \
--     -f scripts/go-live/after-restore.sql -- -v keep_email=<local address> -v new_email=<live address>
--
-- It runs in one transaction and refuses, changing nothing, when no account
-- has keep_email, when that account has no password (the live app signs in
-- with a password only), when new_email is not an address the app accepts,
-- or when deleting the other accounts would take any row of the kept
-- account or any shared food.
--
-- Running it again is harmless when keep_email is then the address it set:
-- give the new address for both. With the first run's keep_email it refuses
-- with "No account has the address", and changes nothing either way.
-- Everything, the statistics included, runs before the one COMMIT, so an
-- ERROR line always means nothing was changed.
--
-- Everything below the marker line is plain SQL. The tests run it without
-- psql, after setting the two go_live.* settings themselves.

\set ON_ERROR_STOP on
\set QUIET on
-- An error names its cause and never prints the failing row, which for
-- users would hold a password hash.
\set VERBOSITY terse
\if :{?keep_email}
\else
DO $$ BEGIN RAISE EXCEPTION 'Give the address of the account to keep: -v keep_email=<address>. Nothing was changed.'; END $$;
\endif
\if :{?new_email}
\else
DO $$ BEGIN RAISE EXCEPTION 'Give the address for the live app: -v new_email=<address>. Nothing was changed.'; END $$;
\endif
SELECT set_config('go_live.keep_email', :'keep_email', false) AS keep_email,
       set_config('go_live.new_email', :'new_email', false) AS new_email;

-- go-live: plain SQL below this line

BEGIN;

DO $$
DECLARE
  keep_raw text := current_setting('go_live.keep_email');
  new_raw text := current_setting('go_live.new_email');
  new_email text := lower(btrim(current_setting('go_live.new_email')));
  kept uuid;
  kept_has_password boolean;
  kept_rows_before bigint := 0;
  kept_rows_after bigint := 0;
  shared_before bigint;
  shared_after bigint;
  n bigint;
  t record;
BEGIN
  SELECT id, password_hash IS NOT NULL INTO kept, kept_has_password
  FROM public.users WHERE email = lower(btrim(keep_raw));
  IF kept IS NULL THEN
    RAISE EXCEPTION 'No account has the address %. Nothing was changed. If the clean-up already ran, give its new address as both keep_email and new_email.', keep_raw;
  END IF;
  IF NOT kept_has_password THEN
    RAISE EXCEPTION 'The account % has no password, and the live app signs in with a password only. Nothing was changed. Add a password in Settings on your laptop, then dump and restore again.', keep_raw;
  END IF;
  -- The app's own rule for an address (zod's email check, after trim and
  -- lower-case). afterRestore.db.test.ts holds the two in step.
  IF new_email !~ '^([a-z0-9_''+-]+\.)*[a-z0-9_''+-]*[a-z0-9_+-]@([a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$' THEN
    RAISE EXCEPTION 'The new address % is not an email address. Nothing was changed.', new_raw;
  END IF;

  -- Every row of the kept account in the app's tables (each one but users has
  -- user_id: afterRestore.db.test.ts holds that), and every shared food and
  -- portion, counted
  -- before and after the other accounts go. Deleting them must take neither.
  FOR t IN SELECT c.relname AS table_name FROM pg_class c JOIN pg_attribute a ON a.attrelid = c.oid
           WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
             AND a.attname = 'user_id' AND NOT a.attisdropped
             AND NOT EXISTS (SELECT 1 FROM pg_depend d
                             WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e')
           ORDER BY c.relname LOOP
    EXECUTE format('SELECT count(*) FROM public.%I WHERE user_id = $1', t.table_name) INTO n USING kept;
    kept_rows_before := kept_rows_before + n;
  END LOOP;
  SELECT (SELECT count(*) FROM public.foods WHERE user_id IS NULL)
       + (SELECT count(*) FROM public.food_portions WHERE user_id IS NULL) INTO shared_before;

  DELETE FROM public.users WHERE id <> kept;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('go_live.other_accounts', n::text, true);

  FOR t IN SELECT c.relname AS table_name FROM pg_class c JOIN pg_attribute a ON a.attrelid = c.oid
           WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
             AND a.attname = 'user_id' AND NOT a.attisdropped
             AND NOT EXISTS (SELECT 1 FROM pg_depend d
                             WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e')
           ORDER BY c.relname LOOP
    EXECUTE format('SELECT count(*) FROM public.%I WHERE user_id = $1', t.table_name) INTO n USING kept;
    kept_rows_after := kept_rows_after + n;
  END LOOP;
  SELECT (SELECT count(*) FROM public.foods WHERE user_id IS NULL)
       + (SELECT count(*) FROM public.food_portions WHERE user_id IS NULL) INTO shared_after;
  IF kept_rows_after <> kept_rows_before OR shared_after <> shared_before THEN
    RAISE EXCEPTION 'Deleting the other accounts would also remove % rows of the account you keep and % shared foods or portions. Nothing was changed.',
      kept_rows_before - kept_rows_after, shared_before - shared_after;
  END IF;

  DELETE FROM public.refresh_tokens;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('go_live.sessions', n::text, true);
  DELETE FROM public.password_reset_tokens;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('go_live.reset_links', n::text, true);
  SELECT count(*) INTO n FROM public.assistant_changes;
  PERFORM set_config('go_live.assistant_changes', n::text, true);
  DELETE FROM public.assistant_connections; -- assistant_changes go with them
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('go_live.assistant_connections', n::text, true);
  DELETE FROM public.removed_entries;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('go_live.removed_entries', n::text, true);

  UPDATE public.users SET email = new_email, updated_at = now() WHERE id = kept AND email <> new_email;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('go_live.address_changed', n::text, true);
END $$;

-- Fresh planner statistics for the app's tables, inside the transaction.
-- A restore brings none.
-- Named one by one, so a role that is not a superuser sees no warnings about
-- the system catalogs it may not analyse.
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT schemaname, tablename FROM pg_tables
           WHERE schemaname IN ('public', 'drizzle') AND tableowner = current_user LOOP
    EXECUTE format('ANALYZE %I.%I', t.schemaname, t.tablename);
  END LOOP;
END $$;

SELECT what, rows::int AS deleted FROM (VALUES
  (1, 'other accounts, with all their rows', current_setting('go_live.other_accounts')),
  (2, 'sessions', current_setting('go_live.sessions')),
  (3, 'password reset links', current_setting('go_live.reset_links')),
  (4, 'assistant connections', current_setting('go_live.assistant_connections')),
  (5, 'recorded assistant changes', current_setting('go_live.assistant_changes')),
  (6, 'entries in the undo buffer', current_setting('go_live.removed_entries'))
) AS done(pos, what, rows) ORDER BY pos;

SELECT email AS account_kept, password_hash IS NOT NULL AS has_password,
       (SELECT count(*) FROM public.users) AS accounts
FROM public.users;

SELECT 'To run it again, give the new address as both keep_email and new_email.' AS next_time;

COMMIT;
