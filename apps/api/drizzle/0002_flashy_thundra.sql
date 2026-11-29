CREATE TABLE "idea_validations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"idea_id" uuid NOT NULL,
	"idea_version_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"model_used" text NOT NULL,
	"composite_score" integer,
	"verdict_tier" text,
	"verdict_label" text,
	"confidence" text,
	"report" jsonb,
	"error_message" text,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "idea_validations" ADD CONSTRAINT "idea_validations_idea_id_ideas_id_fk" FOREIGN KEY ("idea_id") REFERENCES "public"."ideas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idea_validations" ADD CONSTRAINT "idea_validations_idea_version_id_idea_versions_id_fk" FOREIGN KEY ("idea_version_id") REFERENCES "public"."idea_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idea_validations" ADD CONSTRAINT "idea_validations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idea_validations_idea_id_idx" ON "idea_validations" USING btree ("idea_id");--> statement-breakpoint
CREATE INDEX "idea_validations_version_id_idx" ON "idea_validations" USING btree ("idea_version_id");--> statement-breakpoint
CREATE INDEX "idea_validations_user_id_idx" ON "idea_validations" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idea_validations_status_idx" ON "idea_validations" USING btree ("status");