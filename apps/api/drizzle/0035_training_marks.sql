ALTER TABLE "training_pictures" ADD COLUMN "marks" jsonb;--> statement-breakpoint
ALTER TABLE "training_pictures" ADD COLUMN "width" integer;--> statement-breakpoint
ALTER TABLE "training_pictures" ADD COLUMN "height" integer;--> statement-breakpoint
GRANT UPDATE ("marks", "width", "height") ON "training_pictures" TO radarepp_app;
--> statement-breakpoint
-- It runs as the owner, because the role of the platform cannot read the pictures, and it answers
-- only with numbers.
CREATE FUNCTION public.training_counts()
	RETURNS TABLE (company_id uuid, waiting integer, marked integer)
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
	SELECT t.company_id,
		(count(*) FILTER (WHERE t.marks IS NULL))::integer,
		(count(*) FILTER (WHERE t.marks IS NOT NULL))::integer
	FROM public.training_pictures t
	GROUP BY t.company_id
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.training_counts() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.training_counts() TO radarepp_admin;
