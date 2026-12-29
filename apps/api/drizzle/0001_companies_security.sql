-- The company of the current transaction. Without one it is null, and null matches no row.
CREATE FUNCTION current_company_id() RETURNS uuid
	LANGUAGE sql STABLE
	RETURN nullif(current_setting('app.company_id', true), '')::uuid;
--> statement-breakpoint
CREATE POLICY company_isolation ON "companies" TO radarepp_app
	USING (id = current_company_id());
--> statement-breakpoint
GRANT SELECT ON "companies" TO radarepp_app;
