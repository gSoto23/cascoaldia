CREATE TABLE "accident_settings" (
	"company_id" uuid PRIMARY KEY DEFAULT current_company_id() NOT NULL,
	"counting_from" date,
	"policy" text NOT NULL,
	"workplace" text NOT NULL,
	"email" text NOT NULL,
	"phone" text NOT NULL,
	"representative" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "accident_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "accidents" (
	"id" uuid PRIMARY KEY NOT NULL,
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"occurred_on" date NOT NULL,
	"occurred_at" text NOT NULL,
	"shift" text NOT NULL,
	"place" text NOT NULL,
	"where_exactly" text NOT NULL,
	"route" text NOT NULL,
	"activity" text NOT NULL,
	"story" text NOT NULL,
	"equipment" text NOT NULL,
	"witnesses" jsonb NOT NULL,
	"person_id" uuid,
	"form" text,
	"agent" text,
	"trauma" text,
	"body_parts" jsonb,
	"injury_detail" text,
	"first_aid" text,
	"fatal" boolean NOT NULL,
	"stopped_on" date,
	"returned_on" date,
	"reported_on" date,
	"case_number" text DEFAULT '' NOT NULL,
	"study" jsonb,
	"registered_by" text NOT NULL,
	"voided_by" text,
	"void_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "an_injury_is_complete" CHECK (num_nulls("accidents"."person_id", "accidents"."form", "accidents"."agent", "accidents"."trauma", "accidents"."body_parts", "accidents"."injury_detail", "accidents"."first_aid") in (0, 7))
);
--> statement-breakpoint
ALTER TABLE "accidents" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "accident_settings" ADD CONSTRAINT "accident_settings_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accidents" ADD CONSTRAINT "accidents_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accidents" ADD CONSTRAINT "accidents_company_id_person_id_people_company_id_id_fk" FOREIGN KEY ("company_id","person_id") REFERENCES "public"."people"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "accidents_company_id_occurred_on_index" ON "accidents" USING btree ("company_id","occurred_on");--> statement-breakpoint
CREATE POLICY company_isolation ON "accidents" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "accident_settings" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
-- It is never deleted, and who wrote it and when stay.
GRANT SELECT, INSERT, UPDATE (
	occurred_on, occurred_at, shift, place, where_exactly, route, activity, story, equipment,
	witnesses, person_id, form, agent, trauma, body_parts, injury_detail, first_aid, fatal,
	stopped_on, returned_on, reported_on, case_number, study, voided_by, void_reason
) ON "accidents" TO radarepp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "accident_settings" TO radarepp_app;
