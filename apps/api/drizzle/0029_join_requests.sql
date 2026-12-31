CREATE TABLE "join_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"name" text NOT NULL,
	"id_number" text NOT NULL,
	"code" text NOT NULL,
	"token_hash" text NOT NULL,
	"state" text DEFAULT 'waiting' NOT NULL,
	"person_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "join_requests_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "approved_is_someone" CHECK (("join_requests"."state" = 'approved') = ("join_requests"."person_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "join_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "join_requests" ADD CONSTRAINT "join_requests_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "join_requests" ADD CONSTRAINT "join_requests_company_id_person_id_people_company_id_id_fk" FOREIGN KEY ("company_id","person_id") REFERENCES "public"."people"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "join_requests_company_id_created_at_index" ON "join_requests" USING btree ("company_id","created_at");--> statement-breakpoint
CREATE POLICY company_isolation ON "join_requests" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON "join_requests" TO radarepp_app;
--> statement-breakpoint
-- What they wrote stays as it was: it is only approved or refused.
GRANT UPDATE (state, person_id) ON "join_requests" TO radarepp_app;
