-- The grocery tables belong to schema_admin where the server signs in as a member of it, as on Fly.
-- Local and CI databases have no such role and skip the block.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'schema_admin') AND pg_has_role('schema_admin', 'MEMBER') THEN
    ALTER TABLE grocery_lists OWNER TO schema_admin;
    ALTER TABLE grocery_batches OWNER TO schema_admin;
    ALTER TABLE grocery_marks OWNER TO schema_admin;
    ALTER TABLE grocery_items OWNER TO schema_admin;
    ALTER TABLE grocery_choices OWNER TO schema_admin;
  END IF;
END $$;
