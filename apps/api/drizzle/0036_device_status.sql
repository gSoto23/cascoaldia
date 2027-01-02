ALTER TABLE "gate_phones" ADD COLUMN "kind" text;--> statement-breakpoint
ALTER TABLE "gate_phones" ADD COLUMN "version" text;--> statement-breakpoint
ALTER TABLE "gate_phones" ADD COLUMN "camera" boolean;--> statement-breakpoint
ALTER TABLE "gate_phones" ADD COLUMN "model" text;--> statement-breakpoint
ALTER TABLE "gate_phones" ADD COLUMN "waiting" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "gate_phones" ADD COLUMN "stopped_notice_at" timestamp with time zone;--> statement-breakpoint
-- It runs as the owner, because the role of the platform cannot read what a company keeps, and it
-- answers with nothing about the people. `in_use` says if that station scans someone at this hour:
-- on this day of the week, or on any day while it is new.
CREATE FUNCTION public.gate_devices(zone text)
	RETURNS TABLE (id uuid, company_id uuid, name text, last_seen_at timestamptz, kind text,
		version text, camera boolean, model text, waiting integer, in_use boolean)
	LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
	SELECT p.id, p.company_id, p.name, p.last_seen_at, p.kind, p.version, p.camera, p.model, p.waiting,
		p.kind IS NOT DISTINCT FROM 'station' AND EXISTS (
			SELECT FROM public.gate_entries e
			WHERE e.company_id = p.company_id
				AND e.phone_id = p.id
				AND e.scanned_at > now() - interval '28 days'
				AND extract(hour FROM e.scanned_at AT TIME ZONE zone) = extract(hour FROM now() AT TIME ZONE zone)
				AND (p.connected_at > now() - interval '7 days'
					OR extract(dow FROM e.scanned_at AT TIME ZONE zone) = extract(dow FROM now() AT TIME ZONE zone))
		)
	FROM public.gate_phones p
	WHERE p.connected_at IS NOT NULL AND p.disconnected_at IS NULL AND p.last_seen_at IS NOT NULL
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.gate_devices(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.gate_devices(text) TO radarepp_admin;
