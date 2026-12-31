CREATE TABLE "training_pictures" (
	"id" uuid PRIMARY KEY NOT NULL,
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"person_id" uuid NOT NULL,
	"why" text NOT NULL,
	"saw" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "training_pictures" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "training_refusals" (
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"person_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "training_refusals_company_id_person_id_pk" PRIMARY KEY("company_id","person_id")
);
--> statement-breakpoint
ALTER TABLE "training_refusals" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "station_settings" ADD COLUMN "training" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "training_pictures" ADD CONSTRAINT "training_pictures_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_pictures" ADD CONSTRAINT "training_pictures_company_id_person_id_people_company_id_id_fk" FOREIGN KEY ("company_id","person_id") REFERENCES "public"."people"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_refusals" ADD CONSTRAINT "training_refusals_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_refusals" ADD CONSTRAINT "training_refusals_company_id_person_id_people_company_id_id_fk" FOREIGN KEY ("company_id","person_id") REFERENCES "public"."people"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "training_pictures_company_id_person_id_index" ON "training_pictures" USING btree ("company_id","person_id");--> statement-breakpoint
CREATE INDEX "training_pictures_company_id_created_at_index" ON "training_pictures" USING btree ("company_id","created_at");--> statement-breakpoint
CREATE POLICY company_isolation ON "training_pictures" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "training_refusals" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON "training_pictures", "training_refusals" TO radarepp_app;
