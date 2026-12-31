CREATE TABLE "company_brands" (
	"company_id" uuid PRIMARY KEY DEFAULT current_company_id() NOT NULL,
	"color" text,
	"logo_id" uuid,
	"logo" "bytea",
	CONSTRAINT "a_logo_has_an_id" CHECK (("company_brands"."logo" is null) = ("company_brands"."logo_id" is null)),
	CONSTRAINT "a_logo_is_small" CHECK (octet_length("company_brands"."logo") <= 500000)
);
--> statement-breakpoint
ALTER TABLE "company_brands" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "company_brands" ADD CONSTRAINT "company_brands_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE POLICY company_isolation ON "company_brands" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "company_brands" TO radarepp_app;
