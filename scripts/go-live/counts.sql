-- scripts/go-live/counts.sql
--
-- The row counts to compare before and after the move: one line per table
-- that holds the account's data, then the shared foods, then the rows the
-- clean-up removes, then the migrations. Run it on the laptop before the
-- dump and on production after after-restore.sql, each time with that
-- side's address, and compare the two outputs line by line. They match
-- except the lines under "cleaned", which read 0 and 1 on production.
--
--   docker compose exec -T db psql -X -U postgres -d hovimestari -v email=<address> -f - < scripts/go-live/counts.sql
--   fly mpg connect <CLUSTER> --username fly-user --database fly-db -f scripts/go-live/counts.sql -- -v email=<address>

\set ON_ERROR_STOP on
\set QUIET on
\set VERBOSITY terse
\if :{?email}
\else
DO $$ BEGIN RAISE EXCEPTION 'Give the account''s address: -v email=<address>'; END $$;
\endif
SELECT set_config('go_live.email', lower(btrim(:'email')), false) AS email \gset

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE email = current_setting('go_live.email')) THEN
    RAISE EXCEPTION 'No account has the address %.', current_setting('go_live.email');
  END IF;
END $$;

\pset format unaligned
\pset tuples_only on
\pset fieldsep ': '
\pset footer off

WITH me AS (SELECT id FROM public.users WHERE email = current_setting('go_live.email'))
SELECT line, n FROM (VALUES
  (1,  'account: target changes',       (SELECT count(*) FROM public.target_changes WHERE user_id = (SELECT id FROM me))::text),
  (2,  'account: own foods',            (SELECT count(*) FROM public.foods WHERE user_id = (SELECT id FROM me))::text),
  (3,  'account: own portions',         (SELECT count(*) FROM public.food_portions WHERE user_id = (SELECT id FROM me))::text),
  (4,  'account: favourites',           (SELECT count(*) FROM public.food_favourites WHERE user_id = (SELECT id FROM me))::text),
  (5,  'account: barcode lookups',      (SELECT count(*) FROM public.food_lookups WHERE user_id = (SELECT id FROM me))::text),
  (6,  'account: saved meals',          (SELECT count(*) FROM public.saved_meals WHERE user_id = (SELECT id FROM me))::text),
  (7,  'account: recipes',              (SELECT count(*) FROM public.recipes WHERE user_id = (SELECT id FROM me))::text),
  (8,  'account: recipe lines',         (SELECT count(*) FROM public.recipe_ingredients WHERE user_id = (SELECT id FROM me))::text),
  (9,  'account: recipe tags',          (SELECT count(*) FROM public.recipe_tags WHERE user_id = (SELECT id FROM me))::text),
  (10, 'account: batches',              (SELECT count(*) FROM public.cooks WHERE user_id = (SELECT id FROM me))::text),
  (11, 'account: batch lines',          (SELECT count(*) FROM public.cook_ingredients WHERE user_id = (SELECT id FROM me))::text),
  (12, 'account: entries',              (SELECT count(*) FROM public.entries WHERE user_id = (SELECT id FROM me))::text),
  (13, 'account: entries eaten',        (SELECT count(*) FROM public.entries WHERE user_id = (SELECT id FROM me) AND status = 'eaten')::text),
  (14, 'account: first entry',          (SELECT coalesce(min(date)::text, 'none') FROM public.entries WHERE user_id = (SELECT id FROM me))::text),
  (15, 'account: last entry',           (SELECT coalesce(max(date)::text, 'none') FROM public.entries WHERE user_id = (SELECT id FROM me))::text),
  (16, 'account: grocery lists',        (SELECT count(*) FROM public.grocery_lists WHERE user_id = (SELECT id FROM me))::text),
  (17, 'account: grocery batch counts', (SELECT count(*) FROM public.grocery_batches WHERE user_id = (SELECT id FROM me))::text),
  (18, 'account: grocery ticks and changes', (SELECT count(*) FROM public.grocery_marks WHERE user_id = (SELECT id FROM me))::text),
  (19, 'account: grocery items',        (SELECT count(*) FROM public.grocery_items WHERE user_id = (SELECT id FROM me))::text),
  (20, 'account: grocery aisle choices', (SELECT count(*) FROM public.grocery_choices WHERE user_id = (SELECT id FROM me))::text),
  (21, 'account: untracked days',       (SELECT count(*) FROM public.untracked_days WHERE user_id = (SELECT id FROM me))::text),
  (22, 'shared: Fineli foods',          (SELECT count(*) FROM public.foods WHERE source = 'fineli')::text),
  (23, 'shared: Fineli foods retired',  (SELECT count(*) FROM public.foods WHERE source = 'fineli' AND retired_at IS NOT NULL)::text),
  (24, 'shared: Fineli portions',       (SELECT count(*) FROM public.food_portions WHERE user_id IS NULL)::text),
  (25, 'shared: Open Food Facts products', (SELECT count(*) FROM public.foods WHERE source = 'open_food_facts')::text),
  (26, 'cleaned: accounts',             (SELECT count(*) FROM public.users)::text),
  (27, 'cleaned: sessions',             (SELECT count(*) FROM public.refresh_tokens)::text),
  (28, 'cleaned: password reset links', (SELECT count(*) FROM public.password_reset_tokens)::text),
  (29, 'cleaned: assistant connections', (SELECT count(*) FROM public.assistant_connections)::text),
  (30, 'cleaned: assistant changes',    (SELECT count(*) FROM public.assistant_changes)::text),
  (31, 'cleaned: undo buffer',          (SELECT count(*) FROM public.removed_entries)::text),
  (32, 'migrations applied',            (SELECT count(*) FROM drizzle.__drizzle_migrations)::text),
  (33, 'latest migration',              (SELECT max(created_at) FROM drizzle.__drizzle_migrations)::text)
) AS counts(pos, line, n)
ORDER BY pos;
