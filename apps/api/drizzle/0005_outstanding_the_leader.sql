CREATE TABLE "smoke_test_leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"smoke_test_id" uuid NOT NULL,
	"email" text NOT NULL,
	"name" text,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "smoke_tests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"idea_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"content" jsonb NOT NULL,
	"views" integer DEFAULT 0 NOT NULL,
	"cta_clicks" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "smoke_tests_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "smoke_test_leads" ADD CONSTRAINT "smoke_test_leads_smoke_test_id_smoke_tests_id_fk" FOREIGN KEY ("smoke_test_id") REFERENCES "public"."smoke_tests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "smoke_tests" ADD CONSTRAINT "smoke_tests_idea_id_ideas_id_fk" FOREIGN KEY ("idea_id") REFERENCES "public"."ideas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "smoke_tests" ADD CONSTRAINT "smoke_tests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "smoke_test_leads_smoke_test_id_idx" ON "smoke_test_leads" USING btree ("smoke_test_id");--> statement-breakpoint
CREATE INDEX "smoke_tests_idea_id_idx" ON "smoke_tests" USING btree ("idea_id");--> statement-breakpoint
CREATE INDEX "smoke_tests_user_id_idx" ON "smoke_tests" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "smoke_tests_slug_idx" ON "smoke_tests" USING btree ("slug");