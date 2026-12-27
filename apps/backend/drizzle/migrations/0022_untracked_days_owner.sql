-- The untracked days table belongs to schema_admin where the server signs in as a member of it, as on Fly.
-- Local and CI databases have no such role and skip the block.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'schema_admin') AND pg_has_role('schema_admin', 'MEMBER') THEN
    ALTER TABLE untracked_days OWNER TO schema_admin;
  END IF;
END $$;
