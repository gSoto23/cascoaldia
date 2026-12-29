CREATE TABLE "courses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"name" text NOT NULL,
	"required" boolean NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "courses_company_id_id_unique" UNIQUE("company_id","id")
);
--> statement-breakpoint
ALTER TABLE "courses" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "person_courses" (
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"person_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	CONSTRAINT "person_courses_person_id_course_id_pk" PRIMARY KEY("person_id","course_id")
);
--> statement-breakpoint
ALTER TABLE "person_courses" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "position_courses" (
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"position_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	CONSTRAINT "position_courses_position_id_course_id_pk" PRIMARY KEY("position_id","course_id")
);
--> statement-breakpoint
ALTER TABLE "position_courses" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "course_versions" ALTER COLUMN "audience" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "course_versions" ADD COLUMN "course_id" uuid;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_courses" ADD CONSTRAINT "person_courses_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_courses" ADD CONSTRAINT "person_courses_company_id_person_id_people_company_id_id_fk" FOREIGN KEY ("company_id","person_id") REFERENCES "public"."people"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_courses" ADD CONSTRAINT "person_courses_company_id_course_id_courses_company_id_id_fk" FOREIGN KEY ("company_id","course_id") REFERENCES "public"."courses"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "position_courses" ADD CONSTRAINT "position_courses_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "position_courses" ADD CONSTRAINT "position_courses_company_id_position_id_positions_company_id_id_fk" FOREIGN KEY ("company_id","position_id") REFERENCES "public"."positions"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "position_courses" ADD CONSTRAINT "position_courses_company_id_course_id_courses_company_id_id_fk" FOREIGN KEY ("company_id","course_id") REFERENCES "public"."courses"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "courses_name" ON "courses" USING btree ("company_id","name") WHERE "courses"."active";--> statement-breakpoint
ALTER TABLE "course_versions" ADD CONSTRAINT "course_versions_company_id_course_id_courses_company_id_id_fk" FOREIGN KEY ("company_id","course_id") REFERENCES "public"."courses"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_versions" ADD CONSTRAINT "course_versions_company_id_course_id_number_unique" UNIQUE("company_id","course_id","number");--> statement-breakpoint
ALTER TABLE "course_versions" ADD CONSTRAINT "course_versions_are_of_one_course" CHECK (num_nonnulls("course_versions"."audience", "course_versions"."course_id") = 1);--> statement-breakpoint
CREATE POLICY company_isolation ON "courses" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "position_courses" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
CREATE POLICY company_isolation ON "person_courses" TO radarepp_app
	USING (company_id = current_company_id());
--> statement-breakpoint
-- A course is never deleted: its exams keep their name.
GRANT SELECT, INSERT, UPDATE ON "courses" TO radarepp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON "position_courses", "person_courses" TO radarepp_app;
