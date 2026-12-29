CREATE TABLE "contractor_documents" (
	"id" uuid PRIMARY KEY NOT NULL,
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"contractor_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"file_type" text NOT NULL,
	"expires_on" date NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"reason" text,
	"reviewed_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contractor_documents_company_id_id_unique" UNIQUE("company_id","id")
);
--> statement-breakpoint
ALTER TABLE "contractor_documents" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "contractor_links" (
	"contractor_id" uuid PRIMARY KEY NOT NULL,
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "contractor_links_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "contractor_links" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "contractor_workers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"contractor_id" uuid NOT NULL,
	"name" text NOT NULL,
	"job" text NOT NULL,
	"person_id" uuid,
	"starts_on" date,
	"ends_on" date,
	"areas" text DEFAULT '' NOT NULL,
	"authorized_by" text,
	"removed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "contractor_workers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "contractors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"name" text NOT NULL,
	"legal_id" text NOT NULL,
	"contact_name" text NOT NULL,
	"contact_email" text NOT NULL,
	"contact_phone" text NOT NULL,
	"requirements" text[] DEFAULT '{}' NOT NULL,
	CONSTRAINT "contractors_company_id_id_unique" UNIQUE("company_id","id"),
	CONSTRAINT "contractors_company_id_name_unique" UNIQUE("company_id","name")
);
--> statement-breakpoint
ALTER TABLE "contractors" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "payroll_people" (
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"document_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	CONSTRAINT "payroll_people_document_id_person_id_pk" PRIMARY KEY("document_id","person_id")
);
--> statement-breakpoint
ALTER TABLE "payroll_people" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "deliveries" ALTER COLUMN "signature" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "people" ALTER COLUMN "employee_number" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "people" ALTER COLUMN "size" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "deliveries" ADD COLUMN "kind" text DEFAULT 'delivered' NOT NULL;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "kind" text DEFAULT 'plant' NOT NULL;--> statement-breakpoint
ALTER TABLE "contractor_documents" ADD CONSTRAINT "contractor_documents_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contractor_documents" ADD CONSTRAINT "contractor_documents_company_id_contractor_id_contractors_company_id_id_fk" FOREIGN KEY ("company_id","contractor_id") REFERENCES "public"."contractors"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contractor_links" ADD CONSTRAINT "contractor_links_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contractor_links" ADD CONSTRAINT "contractor_links_company_id_contractor_id_contractors_company_id_id_fk" FOREIGN KEY ("company_id","contractor_id") REFERENCES "public"."contractors"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contractor_workers" ADD CONSTRAINT "contractor_workers_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contractor_workers" ADD CONSTRAINT "contractor_workers_company_id_contractor_id_contractors_company_id_id_fk" FOREIGN KEY ("company_id","contractor_id") REFERENCES "public"."contractors"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contractor_workers" ADD CONSTRAINT "contractor_workers_company_id_person_id_people_company_id_id_fk" FOREIGN KEY ("company_id","person_id") REFERENCES "public"."people"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contractors" ADD CONSTRAINT "contractors_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_people" ADD CONSTRAINT "payroll_people_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_people" ADD CONSTRAINT "payroll_people_company_id_document_id_contractor_documents_company_id_id_fk" FOREIGN KEY ("company_id","document_id") REFERENCES "public"."contractor_documents"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_people" ADD CONSTRAINT "payroll_people_company_id_person_id_people_company_id_id_fk" FOREIGN KEY ("company_id","person_id") REFERENCES "public"."people"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contractor_documents_company_id_contractor_id_index" ON "contractor_documents" USING btree ("company_id","contractor_id");--> statement-breakpoint
CREATE INDEX "contractor_workers_company_id_contractor_id_index" ON "contractor_workers" USING btree ("company_id","contractor_id");--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_are_signed" CHECK ("deliveries"."kind" = 'checked' or "deliveries"."signature" is not null);--> statement-breakpoint
ALTER TABLE "people" ADD CONSTRAINT "plant_people_have_number_and_size" CHECK ("people"."kind" = 'contractor' or ("people"."employee_number" is not null and "people"."size" is not null));