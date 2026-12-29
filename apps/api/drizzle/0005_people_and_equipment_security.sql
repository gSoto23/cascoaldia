CREATE POLICY company_isolation ON "positions" TO casco_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "equipment" TO casco_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "position_equipment" TO casco_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "people" TO casco_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "deliveries" TO casco_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "delivery_items" TO casco_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "delivery_corrections" TO casco_app
	USING (company_id = current_company_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "positions", "equipment", "people" TO casco_app;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON "position_equipment" TO casco_app;
--> statement-breakpoint
-- What was signed stays as it was signed: no UPDATE and no DELETE.
GRANT SELECT, INSERT ON "deliveries", "delivery_items", "delivery_corrections" TO casco_app;
