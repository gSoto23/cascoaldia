CREATE TABLE "incident_people" (
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"incident_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	CONSTRAINT "incident_people_incident_id_person_id_pk" PRIMARY KEY("incident_id","person_id")
);
--> statement-breakpoint
ALTER TABLE "incident_people" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "incidents" (
	"id" uuid PRIMARY KEY NOT NULL,
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"occurred_on" date NOT NULL,
	"known_on" date NOT NULL,
	"nature" text NOT NULL,
	"data" text NOT NULL,
	"actions" text NOT NULL,
	"contact" text NOT NULL,
	"everyone" boolean NOT NULL,
	"others" text NOT NULL,
	"registered_by" text NOT NULL,
	"people_told_on" date,
	"people_told_by" text,
	"people_told_how" text,
	"agency_told_on" date,
	"agency_told_by" text,
	"agency_told_how" text,
	"outcome" text,
	"review" text,
	"ended_by" text,
	"ended_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "incidents_company_id_id_unique" UNIQUE("company_id","id")
);
--> statement-breakpoint
ALTER TABLE "incidents" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "incident_people" ADD CONSTRAINT "incident_people_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incident_people" ADD CONSTRAINT "incident_people_company_id_incident_id_incidents_company_id_id_fk" FOREIGN KEY ("company_id","incident_id") REFERENCES "public"."incidents"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incident_people" ADD CONSTRAINT "incident_people_company_id_person_id_people_company_id_id_fk" FOREIGN KEY ("company_id","person_id") REFERENCES "public"."people"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "incident_people_company_id_person_id_index" ON "incident_people" USING btree ("company_id","person_id");--> statement-breakpoint
CREATE POLICY company_isolation ON "incidents" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "incident_people" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
-- It is never deleted, and who wrote it and when stay.
GRANT SELECT, INSERT, UPDATE (
	occurred_on, known_on, nature, data, actions, contact, everyone, others,
	people_told_on, people_told_by, people_told_how,
	agency_told_on, agency_told_by, agency_told_how,
	outcome, review, ended_by, ended_on
) ON "incidents" TO radarepp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON "incident_people" TO radarepp_app;
