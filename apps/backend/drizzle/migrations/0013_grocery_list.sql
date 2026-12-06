CREATE TABLE "grocery_batches" (
	"list_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"recipe_id" uuid NOT NULL,
	"batches" integer NOT NULL,
	"seen_planned" numeric(7, 2) NOT NULL,
	"seen_from" date NOT NULL,
	"seen_to" date NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grocery_batches_list_id_recipe_id_pk" PRIMARY KEY("list_id","recipe_id"),
	CONSTRAINT "grocery_batches_range" CHECK ("grocery_batches"."batches" BETWEEN 0 AND 100 AND "grocery_batches"."seen_planned" > 0 AND "grocery_batches"."seen_to" >= "grocery_batches"."seen_from")
);
--> statement-breakpoint
CREATE TABLE "grocery_choices" (
	"user_id" uuid NOT NULL,
	"key" text NOT NULL,
	"choice" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grocery_choices_user_id_key_pk" PRIMARY KEY("user_id","key"),
	CONSTRAINT "grocery_choices_key" CHECK ("grocery_choices"."key" ~ '^(f:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|n:.{1,80})$'),
	CONSTRAINT "grocery_choices_choice" CHECK ("grocery_choices"."choice" IN ('produce', 'bakery', 'meat-fish', 'dairy', 'frozen', 'pantry', 'drinks', 'other', 'off'))
);
--> statement-breakpoint
CREATE TABLE "grocery_items" (
	"id" uuid PRIMARY KEY NOT NULL,
	"list_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"amount" text,
	"aisle" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grocery_items_name" CHECK (char_length("grocery_items"."name") BETWEEN 1 AND 80),
	CONSTRAINT "grocery_items_amount" CHECK ("grocery_items"."amount" IS NULL OR char_length("grocery_items"."amount") BETWEEN 1 AND 40),
	CONSTRAINT "grocery_items_aisle" CHECK ("grocery_items"."aisle" IN ('produce', 'bakery', 'meat-fish', 'dairy', 'frozen', 'pantry', 'drinks', 'other'))
);
--> statement-breakpoint
CREATE TABLE "grocery_lists" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"from_date" date NOT NULL,
	"to_date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grocery_lists_id_user_uq" UNIQUE("id","user_id"),
	CONSTRAINT "grocery_lists_days" CHECK ("grocery_lists"."to_date" >= "grocery_lists"."from_date" AND "grocery_lists"."to_date" - "grocery_lists"."from_date" <= 13)
);
--> statement-breakpoint
CREATE TABLE "grocery_marks" (
	"list_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"key" text NOT NULL,
	"state" text,
	"seen" jsonb,
	"state_at" timestamp with time zone,
	"own_name" text,
	"own_amount" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grocery_marks_list_id_key_pk" PRIMARY KEY("list_id","key"),
	CONSTRAINT "grocery_marks_key" CHECK ("grocery_marks"."key" ~ '^(f:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|h:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|n:.{1,80})$'),
	CONSTRAINT "grocery_marks_state" CHECK ("grocery_marks"."state" IS NULL OR "grocery_marks"."state" IN ('ticked', 'removed')),
	CONSTRAINT "grocery_marks_state_seen" CHECK (("grocery_marks"."state" IS NULL) = ("grocery_marks"."seen" IS NULL) AND ("grocery_marks"."state" IS NULL) = ("grocery_marks"."state_at" IS NULL)),
	CONSTRAINT "grocery_marks_item_not_removed" CHECK ("grocery_marks"."state" IS DISTINCT FROM 'removed' OR "grocery_marks"."key" NOT LIKE 'h:%'),
	CONSTRAINT "grocery_marks_own_name" CHECK ("grocery_marks"."own_name" IS NULL OR char_length("grocery_marks"."own_name") BETWEEN 1 AND 80),
	CONSTRAINT "grocery_marks_own_amount" CHECK ("grocery_marks"."own_amount" IS NULL OR char_length("grocery_marks"."own_amount") BETWEEN 1 AND 40)
);
--> statement-breakpoint
ALTER TABLE "foods" ADD COLUMN "fineli_ig_class" text;--> statement-breakpoint
ALTER TABLE "foods" ADD COLUMN "fineli_fu_class" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "grocery_store" text DEFAULT 's_kaupat' NOT NULL;--> statement-breakpoint
ALTER TABLE "grocery_batches" ADD CONSTRAINT "grocery_batches_list_fk" FOREIGN KEY ("list_id","user_id") REFERENCES "public"."grocery_lists"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grocery_batches" ADD CONSTRAINT "grocery_batches_recipe_fk" FOREIGN KEY ("recipe_id","user_id") REFERENCES "public"."recipes"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grocery_choices" ADD CONSTRAINT "grocery_choices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grocery_items" ADD CONSTRAINT "grocery_items_list_fk" FOREIGN KEY ("list_id","user_id") REFERENCES "public"."grocery_lists"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grocery_lists" ADD CONSTRAINT "grocery_lists_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grocery_marks" ADD CONSTRAINT "grocery_marks_list_fk" FOREIGN KEY ("list_id","user_id") REFERENCES "public"."grocery_lists"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "grocery_items_list_idx" ON "grocery_items" USING btree ("list_id");--> statement-breakpoint
CREATE UNIQUE INDEX "grocery_lists_user_uq" ON "grocery_lists" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_grocery_store" CHECK ("users"."grocery_store" IN ('s_kaupat', 'none'));