ALTER TABLE "courses" ADD COLUMN "everyone" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "library" text;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_company_id_library_unique" UNIQUE("company_id","library");