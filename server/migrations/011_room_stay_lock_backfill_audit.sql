DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS btree_gist;
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE EXCEPTION
      'btree_gist extension is required for room_stay_locks but could not be created. '
      'Grant CREATE on database or pre-install: CREATE EXTENSION btree_gist;';
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'btree_gist') THEN
    RAISE EXCEPTION
      'btree_gist extension is not installed. Room inventory exclusion constraints cannot be enforced.';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS room_stay_lock_inventory_conflicts (
  id text PRIMARY KEY,
  room_id text NOT NULL,
  source_id text NOT NULL,
  source_kind text NOT NULL CHECK (source_kind IN ('reservation', 'hold')),
  check_in date NOT NULL,
  check_out date NOT NULL,
  overlapping_sources jsonb NOT NULL DEFAULT '[]'::jsonb,
  remediation text NOT NULL,
  detected_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS room_stay_lock_inventory_conflicts_room_idx
  ON room_stay_lock_inventory_conflicts (room_id);

CREATE OR REPLACE FUNCTION movietelle_record_lock_conflict(
  p_room_id text,
  p_source_id text,
  p_source_kind text,
  p_check_in date,
  p_check_out date,
  p_overlapping jsonb
) RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO room_stay_lock_inventory_conflicts (
    id,
    room_id,
    source_id,
    source_kind,
    check_in,
    check_out,
    overlapping_sources,
    remediation
  ) VALUES (
    'rslc_' || p_source_kind || '_' || p_source_id,
    p_room_id,
    p_source_id,
    p_source_kind,
    p_check_in,
    p_check_out,
    COALESCE(p_overlapping, '[]'::jsonb),
    'Reconcile overlapping inventory: set one stay to operational_status cancelled/expired, '
      || 'adjust check-in/check-out dates, or reassign room_id. '
      || 'Then re-run migrations or SELECT movietelle_assert_inventory_lock_coverage().'
  )
  ON CONFLICT (id) DO UPDATE SET
    overlapping_sources = EXCLUDED.overlapping_sources,
    remediation = EXCLUDED.remediation,
    detected_at = now();
END;
$$;

CREATE OR REPLACE FUNCTION movietelle_detect_reservation_overlap_conflicts()
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  recorded integer := 0;
  pair record;
  overlap_payload jsonb;
BEGIN
  FOR pair IN
    SELECT
      a.id AS id_a,
      b.id AS id_b,
      a.room_id,
      a.check_in AS check_in_a,
      a.check_out AS check_out_a,
      b.check_in AS check_in_b,
      b.check_out AS check_out_b
    FROM reservations a
    JOIN reservations b
      ON a.room_id = b.room_id
     AND a.id < b.id
     AND a.operational_status NOT IN ('cancelled', 'expired')
     AND b.operational_status NOT IN ('cancelled', 'expired')
     AND daterange(a.check_in, a.check_out, '[)')
         && daterange(b.check_in, b.check_out, '[)')
  LOOP
    overlap_payload := jsonb_build_array(
      jsonb_build_object(
        'source_id', pair.id_a,
        'lock_kind', 'reservation',
        'check_in', pair.check_in_a,
        'check_out', pair.check_out_a
      ),
      jsonb_build_object(
        'source_id', pair.id_b,
        'lock_kind', 'reservation',
        'check_in', pair.check_in_b,
        'check_out', pair.check_out_b
      )
    );
    PERFORM movietelle_record_lock_conflict(
      pair.room_id,
      pair.id_a,
      'reservation',
      pair.check_in_a,
      pair.check_out_a,
      overlap_payload
    );
    PERFORM movietelle_record_lock_conflict(
      pair.room_id,
      pair.id_b,
      'reservation',
      pair.check_in_b,
      pair.check_out_b,
      overlap_payload
    );
    recorded := recorded + 2;
  END LOOP;
  RETURN recorded;
END;
$$;

CREATE OR REPLACE FUNCTION movietelle_backfill_missing_reservation_locks()
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  r record;
  inserted_count integer := 0;
  overlap_rows jsonb;
BEGIN
  FOR r IN
    SELECT res.id, res.room_id, res.check_in, res.check_out
    FROM reservations res
    WHERE res.operational_status NOT IN ('cancelled', 'expired')
      AND NOT EXISTS (
        SELECT 1
        FROM room_stay_locks l
        WHERE l.source_id = res.id
          AND l.lock_kind = 'reservation'
          AND l.status = 'active'
      )
    ORDER BY res.check_in, res.id
  LOOP
    BEGIN
      INSERT INTO room_stay_locks (
        id,
        room_id,
        check_in,
        check_out,
        lock_kind,
        source_id,
        status,
        expires_at
      ) VALUES (
        'rsl_res_' || r.id,
        r.room_id,
        r.check_in,
        r.check_out,
        'reservation',
        r.id,
        'active',
        NULL
      );
      inserted_count := inserted_count + 1;
    EXCEPTION
      WHEN unique_violation THEN
        BEGIN
          UPDATE room_stay_locks l
          SET
            status = 'active',
            room_id = r.room_id,
            check_in = r.check_in,
            check_out = r.check_out,
            expires_at = NULL
          WHERE l.source_id = r.id
            AND l.lock_kind = 'reservation'
            AND l.status <> 'active';
        EXCEPTION
          WHEN exclusion_violation THEN
            NULL;
        END;
      WHEN exclusion_violation THEN
        NULL;
    END;

    IF NOT EXISTS (
      SELECT 1
      FROM room_stay_locks l
      WHERE l.source_id = r.id
        AND l.lock_kind = 'reservation'
        AND l.status = 'active'
    ) THEN
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'source_id', l.source_id,
            'lock_kind', l.lock_kind,
            'check_in', l.check_in,
            'check_out', l.check_out,
            'status', l.status
          )
        ),
        '[]'::jsonb
      )
      INTO overlap_rows
      FROM room_stay_locks l
      WHERE l.status = 'active'
        AND l.room_id = r.room_id
        AND daterange(l.check_in, l.check_out, '[)')
            && daterange(r.check_in, r.check_out, '[)');

      IF overlap_rows = '[]'::jsonb THEN
        SELECT COALESCE(
          jsonb_agg(
            jsonb_build_object(
              'source_id', other.id,
              'lock_kind', 'reservation',
              'check_in', other.check_in,
              'check_out', other.check_out,
              'status', 'unlocked_reservation'
            )
          ),
          '[]'::jsonb
        )
        INTO overlap_rows
        FROM reservations other
        WHERE other.id <> r.id
          AND other.room_id = r.room_id
          AND other.operational_status NOT IN ('cancelled', 'expired')
          AND daterange(other.check_in, other.check_out, '[)')
              && daterange(r.check_in, r.check_out, '[)');
      END IF;

      PERFORM movietelle_record_lock_conflict(
        r.room_id,
        r.id,
        'reservation',
        r.check_in,
        r.check_out,
        overlap_rows
      );
    END IF;
  END LOOP;

  RETURN inserted_count;
END;
$$;

CREATE OR REPLACE FUNCTION movietelle_backfill_missing_hold_locks()
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  h record;
  inserted_count integer := 0;
  overlap_rows jsonb;
  hold_room_id text;
  hold_check_in date;
  hold_check_out date;
BEGIN
  UPDATE booking_holds bh
  SET payload = jsonb_set(bh.payload, '{status}', '"expired"', true)
  WHERE bh.payload->>'status' = 'active'
    AND (bh.payload->>'expiresAt')::timestamptz <= now();

  UPDATE room_stay_locks l
  SET status = 'expired'
  WHERE l.status = 'active'
    AND l.lock_kind = 'hold'
    AND l.expires_at IS NOT NULL
    AND l.expires_at <= now();

  FOR h IN
    SELECT bh.id, bh.payload
    FROM booking_holds bh
    WHERE bh.payload->>'status' = 'active'
      AND (bh.payload->>'expiresAt')::timestamptz > now()
      AND bh.payload->>'roomId' IS NOT NULL
      AND bh.payload->>'checkIn' IS NOT NULL
      AND bh.payload->>'checkOut' IS NOT NULL
      AND NOT EXISTS (
        SELECT 1
        FROM room_stay_locks l
        WHERE l.source_id = bh.id
          AND l.lock_kind = 'hold'
          AND l.status = 'active'
      )
    ORDER BY (bh.payload->>'expiresAt')::timestamptz, bh.id
  LOOP
    hold_room_id := h.payload->>'roomId';
    hold_check_in := (h.payload->>'checkIn')::date;
    hold_check_out := (h.payload->>'checkOut')::date;

    BEGIN
      INSERT INTO room_stay_locks (
        id,
        room_id,
        check_in,
        check_out,
        lock_kind,
        source_id,
        status,
        expires_at
      ) VALUES (
        'rsl_hold_' || h.id,
        hold_room_id,
        hold_check_in,
        hold_check_out,
        'hold',
        h.id,
        'active',
        (h.payload->>'expiresAt')::timestamptz
      );
      inserted_count := inserted_count + 1;
    EXCEPTION
      WHEN unique_violation THEN
        BEGIN
          UPDATE room_stay_locks l
          SET
            status = 'active',
            room_id = hold_room_id,
            check_in = hold_check_in,
            check_out = hold_check_out,
            expires_at = (h.payload->>'expiresAt')::timestamptz
          WHERE l.source_id = h.id
            AND l.lock_kind = 'hold'
            AND l.status <> 'active';
        EXCEPTION
          WHEN exclusion_violation THEN
            NULL;
        END;
      WHEN exclusion_violation THEN
        NULL;
    END;

    IF NOT EXISTS (
      SELECT 1
      FROM room_stay_locks l
      WHERE l.source_id = h.id
        AND l.lock_kind = 'hold'
        AND l.status = 'active'
    ) THEN
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'source_id', l.source_id,
            'lock_kind', l.lock_kind,
            'check_in', l.check_in,
            'check_out', l.check_out,
            'status', l.status
          )
        ),
        '[]'::jsonb
      )
      INTO overlap_rows
      FROM room_stay_locks l
      WHERE l.status = 'active'
        AND l.room_id = hold_room_id
        AND daterange(l.check_in, l.check_out, '[)')
            && daterange(hold_check_in, hold_check_out, '[)');

      PERFORM movietelle_record_lock_conflict(
        hold_room_id,
        h.id,
        'hold',
        hold_check_in,
        hold_check_out,
        overlap_rows
      );
    END IF;
  END LOOP;

  RETURN inserted_count;
END;
$$;

CREATE OR REPLACE FUNCTION movietelle_assert_inventory_lock_coverage()
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  missing_reservations integer;
  conflict_count integer;
BEGIN
  SELECT count(*)::integer
  INTO missing_reservations
  FROM reservations res
  WHERE res.operational_status NOT IN ('cancelled', 'expired')
    AND NOT EXISTS (
      SELECT 1
      FROM room_stay_locks l
      WHERE l.source_id = res.id
        AND l.lock_kind = 'reservation'
        AND l.status = 'active'
    );

  SELECT count(*)::integer
  INTO conflict_count
  FROM room_stay_lock_inventory_conflicts;

  IF conflict_count > 0 THEN
    RAISE EXCEPTION
      'room_stay_lock inventory has % unresolved conflict row(s) in '
      'room_stay_lock_inventory_conflicts. Reconcile overlapping stays before deploy.',
      conflict_count;
  END IF;

  IF missing_reservations > 0 THEN
    RAISE EXCEPTION
      'room_stay_lock backfill incomplete: % blocking reservation(s) lack an active lock. '
      'Run SELECT movietelle_backfill_missing_reservation_locks(); '
      'SELECT movietelle_assert_inventory_lock_coverage();',
      missing_reservations;
  END IF;
END;
$$;

SELECT movietelle_detect_reservation_overlap_conflicts();
SELECT movietelle_backfill_missing_reservation_locks();
SELECT movietelle_backfill_missing_hold_locks();
SELECT movietelle_assert_inventory_lock_coverage();