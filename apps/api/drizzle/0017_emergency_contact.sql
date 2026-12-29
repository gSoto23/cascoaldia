ALTER TABLE "people" ADD COLUMN "emergency_name" text;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "emergency_phone" text;--> statement-breakpoint
ALTER TABLE "people" ADD CONSTRAINT "emergency_contact_is_complete" CHECK (("people"."emergency_name" is null) = ("people"."emergency_phone" is null));