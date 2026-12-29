CREATE POLICY company_isolation ON "contractors" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "contractor_links" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "contractor_documents" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "contractor_workers" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "payroll_people" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
-- What the manager already reviewed stays, with its reason. Only what still waits can be replaced.
CREATE POLICY only_pending ON "contractor_documents" AS RESTRICTIVE FOR DELETE TO radarepp_app
	USING (status = 'pending');
--> statement-breakpoint
-- Someone who was authorized stays in the history.
CREATE POLICY only_waiting ON "contractor_workers" AS RESTRICTIVE FOR DELETE TO radarepp_app
	USING (person_id IS NULL);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "contractors" TO radarepp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "contractor_links", "contractor_documents", "contractor_workers" TO radarepp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON "payroll_people" TO radarepp_app;
