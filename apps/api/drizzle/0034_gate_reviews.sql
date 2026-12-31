ALTER TABLE "gate_entries" ADD CONSTRAINT "gate_entries_company_id_id_unique" UNIQUE("company_id","id");--> statement-breakpoint
CREATE TABLE "gate_reviews" (
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"entry_id" uuid NOT NULL,
	"reviewed_by" text NOT NULL,
	"wore" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gate_reviews_company_id_entry_id_pk" PRIMARY KEY("company_id","entry_id")
);
--> statement-breakpoint
ALTER TABLE "gate_reviews" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "gate_reviews" ADD CONSTRAINT "gate_reviews_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_reviews" ADD CONSTRAINT "gate_reviews_company_id_entry_id_gate_entries_company_id_id_fk" FOREIGN KEY ("company_id","entry_id") REFERENCES "public"."gate_entries"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gate_reviews_company_id_created_at_index" ON "gate_reviews" USING btree ("company_id","created_at");--> statement-breakpoint
CREATE POLICY company_isolation ON "gate_reviews" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
-- The first one stays: nobody changes who checked it.
GRANT SELECT, INSERT ON "gate_reviews" TO radarepp_app;
--> statement-breakpoint
GRANT UPDATE ("why") ON "training_pictures" TO radarepp_app;
