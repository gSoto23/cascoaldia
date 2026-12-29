CREATE POLICY company_isolation ON "orders" TO casco_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "order_items" TO casco_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "order_people" TO casco_app
	USING (company_id = current_company_id());
--> statement-breakpoint
-- What was asked for stays as it was: an order can only be cancelled.
GRANT SELECT, INSERT ON "orders", "order_items", "order_people" TO casco_app;
--> statement-breakpoint
GRANT UPDATE (cancelled_at) ON "orders" TO casco_app;
--> statement-breakpoint
UPDATE "equipment" SET sized = true WHERE picture IN ('gloves', 'vest');
--> statement-breakpoint
-- Signing in also asks whether the company is active, and sees nothing else of it.
CREATE POLICY sign_in ON "companies" FOR SELECT TO casco_auth USING (true);
--> statement-breakpoint
GRANT SELECT (id, active) ON "companies" TO casco_auth;
--> statement-breakpoint
-- No role of the API can name an administrator.
GRANT SELECT ON "auth"."administrators" TO casco_auth;
--> statement-breakpoint
-- The platform's own role: companies and who enters, and nothing that a company keeps.
CREATE POLICY administration ON "companies" TO casco_admin USING (true);
--> statement-breakpoint
CREATE POLICY administration ON "managers" TO casco_admin USING (true);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "companies" TO casco_admin;
--> statement-breakpoint
GRANT SELECT, INSERT ON "managers" TO casco_admin;
--> statement-breakpoint
GRANT USAGE ON SCHEMA auth TO casco_admin;
--> statement-breakpoint
GRANT SELECT (id, name, email), INSERT, DELETE ON "auth"."user" TO casco_admin;
--> statement-breakpoint
GRANT SELECT (user_id) ON "auth"."account" TO casco_admin;
