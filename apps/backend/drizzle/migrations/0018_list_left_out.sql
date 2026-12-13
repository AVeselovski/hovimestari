ALTER TABLE "users" ADD COLUMN "list_left_out_kinds" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "list_left_out_sources" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_list_left_out_kinds" CHECK ("users"."list_left_out_kinds" <@ ARRAY['recipe', 'saved_meal', 'food']::text[]);--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_list_left_out_sources" CHECK (cardinality("users"."list_left_out_sources") <= 50);