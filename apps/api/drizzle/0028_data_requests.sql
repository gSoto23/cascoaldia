CREATE TABLE "data_requests" (
	"id" uuid PRIMARY KEY NOT NULL,
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"person_id" uuid,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"detail" text NOT NULL,
	"contact" text DEFAULT '' NOT NULL,
	"received_on" date NOT NULL,
	"registered_by" text,
	"question" text,
	"asked_on" date,
	"reply" text,
	"replied_on" date,
	"outcome" text,
	"answer" text,
	"answered_by" text,
	"answered_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "data_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "data_requests" ADD CONSTRAINT "data_requests_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "data_requests" ADD CONSTRAINT "data_requests_company_id_person_id_people_company_id_id_fk" FOREIGN KEY ("company_id","person_id") REFERENCES "public"."people"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "data_requests_company_id_person_id_index" ON "data_requests" USING btree ("company_id","person_id");--> statement-breakpoint
CREATE POLICY company_isolation ON "data_requests" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
-- What was asked stays as it was: it can only be completed and answered.
GRANT SELECT, INSERT ON "data_requests" TO radarepp_app;
--> statement-breakpoint
GRANT UPDATE (question, asked_on, reply, replied_on, outcome, answer, answered_by, answered_on)
	ON "data_requests" TO radarepp_app;
