-- What is not checked is no longer written.
UPDATE "station_settings" SET "checks" = (
	SELECT coalesce(jsonb_object_agg(key, value), '{}') FROM jsonb_each("checks") WHERE value <> '"off"'
);
