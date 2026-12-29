CREATE TABLE "gate_entries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"phone_id" uuid NOT NULL,
	"person_id" uuid,
	"passed" boolean NOT NULL,
	"reasons" jsonb NOT NULL,
	"scanned_at" timestamp with time zone NOT NULL,
	"list_made_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gate_entries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "gate_notices" (
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"day" date NOT NULL,
	"subject_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gate_notices_company_id_day_subject_id_pk" PRIMARY KEY("company_id","day","subject_id")
);
--> statement-breakpoint
ALTER TABLE "gate_notices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "gate_phones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid DEFAULT current_company_id() NOT NULL,
	"name" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"connected_at" timestamp with time zone,
	"last_seen_at" timestamp with time zone,
	"disconnected_at" timestamp with time zone,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gate_phones_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "gate_phones_company_id_id_unique" UNIQUE("company_id","id")
);
--> statement-breakpoint
ALTER TABLE "gate_phones" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "gate_entries" ADD CONSTRAINT "gate_entries_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_entries" ADD CONSTRAINT "gate_entries_company_id_phone_id_gate_phones_company_id_id_fk" FOREIGN KEY ("company_id","phone_id") REFERENCES "public"."gate_phones"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_entries" ADD CONSTRAINT "gate_entries_company_id_person_id_people_company_id_id_fk" FOREIGN KEY ("company_id","person_id") REFERENCES "public"."people"("company_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_notices" ADD CONSTRAINT "gate_notices_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_phones" ADD CONSTRAINT "gate_phones_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gate_entries_company_id_scanned_at_index" ON "gate_entries" USING btree ("company_id","scanned_at");