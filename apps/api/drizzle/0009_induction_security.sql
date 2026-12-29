CREATE POLICY company_isolation ON "course_versions" TO casco_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "induction_attempts" TO casco_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "induction_corrections" TO casco_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "induction_links" TO casco_app
	USING (company_id = current_company_id());
--> statement-breakpoint
-- What was published and answered stays as it was: no UPDATE and no DELETE.
GRANT SELECT, INSERT ON "course_versions", "induction_attempts", "induction_corrections" TO casco_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "induction_links" TO casco_app;
