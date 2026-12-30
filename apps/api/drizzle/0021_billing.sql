CREATE SCHEMA "billing";
--> statement-breakpoint
CREATE TABLE "billing"."agreements" (
	"company_id" uuid PRIMARY KEY NOT NULL,
	"prices" jsonb NOT NULL,
	"guard" boolean NOT NULL,
	"stations" integer NOT NULL,
	"every" text NOT NULL,
	"starts_on" text NOT NULL,
	"email" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "billing"."charges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"month" text NOT NULL,
	"every" text NOT NULL,
	"plant" integer NOT NULL,
	"contractors" integer NOT NULL,
	"currency" text NOT NULL,
	"lines" jsonb NOT NULL,
	"total" bigint NOT NULL,
	"due_on" date NOT NULL,
	"invoice" text DEFAULT '' NOT NULL,
	"voided_at" timestamp with time zone,
	"reminded_at" timestamp with time zone,
	"overdue_notice_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "charges_company_id_month_unique" UNIQUE("company_id","month")
);
--> statement-breakpoint
CREATE TABLE "billing"."payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"charge_id" uuid NOT NULL,
	"amount" bigint NOT NULL,
	"paid_on" date NOT NULL,
	"method" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "something_was_paid" CHECK ("billing"."payments"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "billing"."settings" (
	"id" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"prices" jsonb NOT NULL,
	"due_days" integer NOT NULL,
	"notice_days" integer NOT NULL,
	CONSTRAINT "only_one" CHECK ("billing"."settings"."id")
);
--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "left_on" date;--> statement-breakpoint
ALTER TABLE "billing"."agreements" ADD CONSTRAINT "agreements_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing"."charges" ADD CONSTRAINT "charges_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing"."payments" ADD CONSTRAINT "payments_charge_id_charges_id_fk" FOREIGN KEY ("charge_id") REFERENCES "billing"."charges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payments_charge_id_index" ON "billing"."payments" USING btree ("charge_id");--> statement-breakpoint
GRANT USAGE ON SCHEMA billing TO radarepp_admin;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "billing"."settings", "billing"."charges" TO radarepp_admin;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "billing"."agreements" TO radarepp_admin;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON "billing"."payments" TO radarepp_admin;
--> statement-breakpoint
-- How many could enter on any day of that month. It runs as the owner, because the role of the
-- platform cannot read the people, and it answers only with numbers.
CREATE FUNCTION billing.active_users(month date)
	RETURNS TABLE (company_id uuid, plant integer, contractors integer)
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
	SELECT p.company_id,
		(count(*) FILTER (WHERE p.kind = 'plant'))::integer,
		(count(*) FILTER (WHERE p.kind = 'contractor'))::integer
	FROM public.people p
	CROSS JOIN (SELECT month AS first, (month + interval '1 month - 1 day')::date AS last) m
	WHERE (p.active OR p.left_on >= m.first)
		AND (p.created_at AT TIME ZONE 'America/Costa_Rica')::date <= m.last
		AND (p.kind = 'plant' OR EXISTS (
			SELECT FROM public.contractor_workers w
			WHERE w.company_id = p.company_id AND w.person_id = p.id
				AND w.starts_on <= m.last AND w.ends_on >= m.first
				AND (w.removed_at IS NULL
					OR (w.removed_at AT TIME ZONE 'America/Costa_Rica')::date >= m.first)
		))
	GROUP BY p.company_id
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION billing.active_users(date) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION billing.active_users(date) TO radarepp_admin;
