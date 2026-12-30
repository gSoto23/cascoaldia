ALTER TABLE "companies" ADD COLUMN "slug" text DEFAULT 'cuenta-' || left(gen_random_uuid()::text, 8) NOT NULL;--> statement-breakpoint
ALTER TABLE "managers" ADD COLUMN "role" text DEFAULT 'safety' NOT NULL;--> statement-breakpoint
ALTER TABLE "companies" ADD CONSTRAINT "companies_slug_unique" UNIQUE("slug");--> statement-breakpoint
-- Those already there get the one that comes from their name, unless it repeats or is not valid.
UPDATE "companies" SET slug = named.slug FROM (
	SELECT id, slug, count(*) OVER (PARTITION BY slug) AS times FROM (
		SELECT id, trim('-' FROM regexp_replace(
			translate(lower(name), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]+', '-', 'g')) AS slug
		FROM "companies"
	) AS every
) AS named
WHERE named.id = "companies".id AND times = 1 AND named.slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$';
--> statement-breakpoint
-- The address is known before anyone signs in.
GRANT SELECT (slug) ON "companies" TO radarepp_auth;
--> statement-breakpoint
-- Only what someone may do. Which company they work for never changes.
GRANT UPDATE (role) ON "managers" TO radarepp_admin;
