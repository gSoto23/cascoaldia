ALTER TABLE "people" DROP CONSTRAINT "plant_people_have_number_and_size";--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "sizes" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "people" ADD CONSTRAINT "plant_people_have_number" CHECK ("people"."kind" = 'contractor' or "people"."employee_number" is not null);--> statement-breakpoint
-- The only size there was is the one of the clothes, and gloves were ordered with it.
UPDATE "people" SET "sizes" = jsonb_build_object('clothes', upper(trim("size")), 'gloves', upper(trim("size")))
WHERE "kind" = 'plant' AND trim("size") <> '';--> statement-breakpoint
-- Shoes had no size of their own until now.
UPDATE "equipment" SET "sized" = true WHERE "picture" = 'shoes';
