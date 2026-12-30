CREATE TABLE "station_settings" (
	"company_id" uuid PRIMARY KEY DEFAULT current_company_id() NOT NULL,
	"face" boolean NOT NULL,
	"checks" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "station_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "face_permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"person_id" uuid NOT NULL,
	"version" text NOT NULL,
	"accepted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"withdrawn_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "face_permissions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "gate_notices" DROP CONSTRAINT "gate_notices_company_id_day_subject_id_pk";--> statement-breakpoint
ALTER TABLE "gate_notices" ADD COLUMN "passed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "gate_notices" ADD CONSTRAINT "gate_notices_company_id_day_subject_id_passed_pk" PRIMARY KEY("company_id","day","subject_id","passed");--> statement-breakpoint
ALTER TABLE "station_settings" ADD CONSTRAINT "station_settings_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "face_permissions" ADD CONSTRAINT "face_permissions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "face_permissions" ADD CONSTRAINT "face_permissions_company_id_person_id_people_company_id_id_fk" FOREIGN KEY ("company_id","person_id") REFERENCES "public"."people"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "face_permissions_current" ON "face_permissions" USING btree ("company_id","person_id") WHERE "face_permissions"."withdrawn_at" is null;--> statement-breakpoint
CREATE POLICY company_isolation ON "station_settings" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "face_permissions" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "station_settings" TO radarepp_app;
--> statement-breakpoint
-- What was accepted stays as proof: it can only be withdrawn.
GRANT SELECT, INSERT, UPDATE ("withdrawn_at") ON "face_permissions" TO radarepp_app;
