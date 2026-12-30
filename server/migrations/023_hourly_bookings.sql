-- Hourly stays: check-in/check-out become whole-hour Manila local timestamps,
-- inventory locks overlap on precise instants rather than calendar days, and
-- workspaces gain a configurable minimum booking duration (default 4 hours).

ALTER TABLE room_stay_locks
  DROP CONSTRAINT IF EXISTS room_stay_locks_no_active_overlap;

ALTER TABLE reservations
  ALTER COLUMN check_in TYPE timestamptz
    USING COALESCE(
      CASE
        WHEN payload->>'checkIn' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
          THEN (payload->>'checkIn') || 'T00:00:00+08:00'
        WHEN payload->>'checkIn' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}'
          THEN (payload->>'checkIn') || ':00+08:00'
        ELSE NULL
      END,
      check_in::text || ' 00:00:00+08'
    )::timestamptz,
  ALTER COLUMN check_out TYPE timestamptz
    USING COALESCE(
      CASE
        WHEN payload->>'checkOut' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
          THEN (payload->>'checkOut') || 'T00:00:00+08:00'
        WHEN payload->>'checkOut' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}'
          THEN (payload->>'checkOut') || ':00+08:00'
        ELSE NULL
      END,
      check_out::text || ' 00:00:00+08'
    )::timestamptz;

ALTER TABLE room_stay_locks
  ALTER COLUMN check_in TYPE timestamptz
    USING (check_in::text || ' 00:00:00+08')::timestamptz,
  ALTER COLUMN check_out TYPE timestamptz
    USING (check_out::text || ' 00:00:00+08')::timestamptz;

ALTER TABLE room_stay_locks
  ADD CONSTRAINT room_stay_locks_no_active_overlap
  EXCLUDE USING gist (
    room_id WITH =,
    tstzrange(check_in, check_out, '[)') WITH &&
  )
  WHERE (status = 'active');

-- Normalize stored date-only stay strings to whole-hour Manila local timestamps.
UPDATE reservations r
SET payload = jsonb_set(
      jsonb_set(payload, '{checkIn}', to_jsonb(
        CASE WHEN payload->>'checkIn' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
          THEN (payload->>'checkIn') || 'T00:00'
          ELSE payload->>'checkIn' END
      ), true),
      '{checkOut}', to_jsonb(
        CASE WHEN payload->>'checkOut' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
          THEN (payload->>'checkOut') || 'T00:00'
          ELSE payload->>'checkOut' END
      ), true)
WHERE payload->>'checkIn' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
   OR payload->>'checkOut' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$';

UPDATE booking_holds bh
SET payload = jsonb_set(
      jsonb_set(payload, '{checkIn}', to_jsonb(
        CASE WHEN payload->>'checkIn' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
          THEN (payload->>'checkIn') || 'T00:00'
          ELSE payload->>'checkIn' END
      ), true),
      '{checkOut}', to_jsonb(
        CASE WHEN payload->>'checkOut' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
          THEN (payload->>'checkOut') || 'T00:00'
          ELSE payload->>'checkOut' END
      ), true)
WHERE payload->>'checkIn' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
   OR payload->>'checkOut' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$';

UPDATE booking_attempts ba
SET payload = jsonb_set(
      jsonb_set(payload, '{checkIn}', to_jsonb(
        CASE WHEN payload->>'checkIn' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
          THEN (payload->>'checkIn') || 'T00:00'
          ELSE payload->>'checkIn' END
      ), true),
      '{checkOut}', to_jsonb(
        CASE WHEN payload->>'checkOut' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
          THEN (payload->>'checkOut') || 'T00:00'
          ELSE payload->>'checkOut' END
      ), true)
WHERE payload->>'checkIn' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
   OR payload->>'checkOut' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$';

-- Convert historical nightly pricing snapshots to hourly equivalents.
UPDATE reservations r
SET payload = jsonb_set(payload, '{pricingSnapshot}', (
  SELECT (ps - 'nights' - 'nightlyRate')
         || jsonb_build_object(
              'hours', COALESCE((ps->>'nights')::numeric * 24, 0),
              'hourlyRate', COALESCE((ps->>'nightlyRate')::numeric / 24, 0)
            )
  FROM jsonb_array_elements(CASE
    WHEN jsonb_typeof(payload->'pricingSnapshot') = 'object'
      THEN jsonb_build_array(payload->'pricingSnapshot')
      ELSE '[]'::jsonb END) AS ps
))
WHERE jsonb_typeof(payload->'pricingSnapshot') = 'object'
  AND payload->'pricingSnapshot' ? 'nights';

UPDATE booking_attempts ba
SET payload = jsonb_set(payload, '{pricing}', (
  SELECT (ps - 'nights' - 'nightlyRate')
         || jsonb_build_object(
              'hours', COALESCE((ps->>'nights')::numeric * 24, 0),
              'hourlyRate', COALESCE((ps->>'nightlyRate')::numeric / 24, 0)
            )
  FROM jsonb_array_elements(CASE
    WHEN jsonb_typeof(payload->'pricing') = 'object'
      THEN jsonb_build_array(payload->'pricing')
      ELSE '[]'::jsonb END) AS ps
))
WHERE jsonb_typeof(payload->'pricing') = 'object'
  AND payload->'pricing' ? 'nights';

UPDATE app_settings
SET payload = jsonb_set(payload, '{minimumHours}', '4'::jsonb, true)
WHERE NOT (payload ? 'minimumHours');
