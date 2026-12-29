CREATE TABLE "course_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"audience" text NOT NULL,
	"number" integer NOT NULL,
	"content" jsonb NOT NULL,
	"published_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "course_versions_company_id_id_unique" UNIQUE("company_id","id"),
	CONSTRAINT "course_versions_company_id_audience_number_unique" UNIQUE("company_id","audience","number")
);
--> statement-breakpoint
ALTER TABLE "course_versions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "induction_attempts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"person_id" uuid NOT NULL,
	"version_id" uuid NOT NULL,
	"answers" integer[] NOT NULL,
	"correct" integer NOT NULL,
	"taken_on" date NOT NULL,
	"expires_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "induction_attempts_company_id_id_unique" UNIQUE("company_id","id")
);
--> statement-breakpoint
ALTER TABLE "induction_attempts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "induction_corrections" (
	"attempt_id" uuid PRIMARY KEY NOT NULL,
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"reason" text NOT NULL,
	"corrected_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "induction_corrections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "induction_links" (
	"person_id" uuid PRIMARY KEY NOT NULL,
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "induction_links_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "induction_links" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "course_versions" ADD CONSTRAINT "course_versions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "induction_attempts" ADD CONSTRAINT "induction_attempts_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "induction_attempts" ADD CONSTRAINT "induction_attempts_company_id_person_id_people_company_id_id_fk" FOREIGN KEY ("company_id","person_id") REFERENCES "public"."people"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "induction_attempts" ADD CONSTRAINT "induction_attempts_company_id_version_id_course_versions_company_id_id_fk" FOREIGN KEY ("company_id","version_id") REFERENCES "public"."course_versions"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "induction_corrections" ADD CONSTRAINT "induction_corrections_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "induction_corrections" ADD CONSTRAINT "induction_corrections_company_id_attempt_id_induction_attempts_company_id_id_fk" FOREIGN KEY ("company_id","attempt_id") REFERENCES "public"."induction_attempts"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "induction_links" ADD CONSTRAINT "induction_links_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "induction_links" ADD CONSTRAINT "induction_links_company_id_person_id_people_company_id_id_fk" FOREIGN KEY ("company_id","person_id") REFERENCES "public"."people"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "induction_attempts_company_id_person_id_index" ON "induction_attempts" USING btree ("company_id","person_id");