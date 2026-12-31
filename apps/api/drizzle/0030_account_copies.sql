CREATE TABLE "account_copies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"taken_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account_copies" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "account_copies" ADD CONSTRAINT "account_copies_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_copies_company_id_created_at_index" ON "account_copies" USING btree ("company_id","created_at");--> statement-breakpoint
CREATE POLICY company_isolation ON "account_copies" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
-- Who took it stays written.
GRANT SELECT, INSERT ON "account_copies" TO radarepp_app;
