CREATE POLICY company_isolation ON "gate_phones" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "gate_entries" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "gate_notices" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
-- A disconnected phone stays, to name its entries: no DELETE.
GRANT SELECT, INSERT, UPDATE ON "gate_phones" TO radarepp_app;
--> statement-breakpoint
-- What happened at the gate stays as it was: no UPDATE and no DELETE.
GRANT SELECT, INSERT ON "gate_entries", "gate_notices" TO radarepp_app;
