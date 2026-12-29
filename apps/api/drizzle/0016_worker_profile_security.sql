CREATE POLICY company_isolation ON "worker_pins" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "worker_phones" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "worker_terms" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "worker_pins" TO radarepp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON "worker_phones" TO radarepp_app;
--> statement-breakpoint
-- What someone accepted is proof: no UPDATE and no DELETE.
GRANT SELECT, INSERT ON "worker_terms" TO radarepp_app;
