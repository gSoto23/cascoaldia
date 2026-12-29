-- Signing in happens before the company is known, so it has its own role and its own schema.
GRANT USAGE ON SCHEMA auth TO radarepp_auth;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA auth TO radarepp_auth;
--> statement-breakpoint
-- The only company table that role can read: it answers which company a person works for.
CREATE POLICY sign_in ON "managers" FOR SELECT TO radarepp_auth USING (true);
--> statement-breakpoint
GRANT SELECT ON "managers" TO radarepp_auth;
--> statement-breakpoint
CREATE POLICY company_isolation ON "managers" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
GRANT SELECT ON "managers" TO radarepp_app;
