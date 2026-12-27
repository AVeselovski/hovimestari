CREATE TABLE "untracked_days" (
	"user_id" uuid NOT NULL,
	"date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "untracked_days_user_id_date_pk" PRIMARY KEY("user_id","date")
);
--> statement-breakpoint
-- The key to users comes before the CHECK on assistant_changes, moved up by hand. The server still answers while this
-- runs, and its writes lock users first and assistant_changes after. The other way round, the two could wait for each other.
ALTER TABLE "untracked_days" ADD CONSTRAINT "untracked_days_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assistant_changes" DROP CONSTRAINT "assistant_changes_action";--> statement-breakpoint
ALTER TABLE "assistant_changes" ADD CONSTRAINT "assistant_changes_action" CHECK ("assistant_changes"."action" IN ('entry.added', 'entry.changed', 'entries.marked', 'entries.copied', 'entries.removed', 'entry.restored', 'food.created', 'food.changed', 'portion.added', 'portion.changed', 'favourite.set', 'favourite.unset', 'saved_meal.created', 'saved_meal.changed', 'saved_meal.archived', 'saved_meal.restored', 'saved_meal.favourite_set', 'saved_meal.favourite_unset', 'targets.set', 'targets.removed', 'deletion.requested', 'recipe.created', 'recipe.changed', 'recipe.archived', 'recipe.restored', 'recipe.favourite_set', 'recipe.favourite_unset', 'cook.logged', 'grocery_list.days_set', 'grocery_list.cleared', 'grocery_list.batches_set', 'grocery_list.ticks_set', 'grocery_list.item_added', 'grocery_list.line_changed', 'grocery_list.lines_removed', 'entries.planned', 'list_left_out.set', 'cook.changed', 'days.untracked_set'));