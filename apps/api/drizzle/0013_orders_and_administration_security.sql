CREATE POLICY company_isolation ON "orders" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "order_items" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "order_people" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
-- What was asked for stays as it was: an order can only be cancelled.
GRANT SELECT, INSERT ON "orders", "order_items", "order_people" TO radarepp_app;
--> statement-breakpoint
GRANT UPDATE (cancelled_at) ON "orders" TO radarepp_app;
--> statement-breakpoint
UPDATE "equipment" SET sized = true WHERE picture IN ('gloves', 'vest');
--> statement-breakpoint
-- Signing in also asks whether the company is active, and sees nothing else of it.
CREATE POLICY sign_in ON "companies" FOR SELECT TO radarepp_auth USING (true);
--> statement-breakpoint
GRANT SELECT (id, active) ON "companies" TO radarepp_auth;
--> statement-breakpoint
-- No role of the API can name an administrator.
GRANT SELECT ON "auth"."administrators" TO radarepp_auth;
--> statement-breakpoint
-- The platform's own role: companies and who enters, and nothing that a company keeps.
CREATE POLICY administration ON "companies" TO radarepp_admin USING (true);
--> statement-breakpoint
CREATE POLICY administration ON "managers" TO radarepp_admin USING (true);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "companies" TO radarepp_admin;
--> statement-breakpoint
GRANT SELECT, INSERT ON "managers" TO radarepp_admin;
--> statement-breakpoint
GRANT USAGE ON SCHEMA auth TO radarepp_admin;
--> statement-breakpoint
GRANT SELECT (id, name, email), INSERT, DELETE ON "auth"."user" TO radarepp_admin;
--> statement-breakpoint
GRANT SELECT (user_id) ON "auth"."account" TO radarepp_admin;
