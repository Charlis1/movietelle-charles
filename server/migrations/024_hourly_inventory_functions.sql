-- Hourly inventory: update the inventory reconciliation helpers created by
-- earlier migrations to compare precise tstzrange instants instead of dates.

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
     AND tstzrange(a.check_in, a.check_out, '[)')
         && tstzrange(b.check_in, b.check_out, '[)')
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
      pair.id_b,
      overlap_payload
    );
    recorded := recorded + 1;
  END LOOP;
  RETURN recorded;
END;
$$;

CREATE OR REPLACE FUNCTION movietelle_backfill_inventory_conflicts()
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  r record;
  peer record;
  recorded integer := 0;
  overlap_payload jsonb;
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
  LOOP
    FOR peer IN
      SELECT other.id AS peer_id, other.check_in, other.check_out
      FROM reservations other
      WHERE other.id <> r.id
        AND other.room_id = r.room_id
        AND other.operational_status NOT IN ('cancelled', 'expired')
        AND tstzrange(other.check_in, other.check_out, '[)')
            && tstzrange(r.check_in, r.check_out, '[)')
    LOOP
      overlap_payload := jsonb_build_array(
        jsonb_build_object(
          'source_id', r.id,
          'lock_kind', 'reservation',
          'check_in', r.check_in,
          'check_out', r.check_out
        ),
        jsonb_build_object(
          'source_id', peer.peer_id,
          'lock_kind', 'reservation',
          'check_in', peer.check_in,
          'check_out', peer.check_out
        )
      );
      PERFORM movietelle_record_lock_conflict(
        r.room_id,
        r.id,
        peer.peer_id,
        overlap_payload
      );
      recorded := recorded + 1;
    END LOOP;

    FOR peer IN
      SELECT l.source_id AS peer_id, l.lock_kind, l.check_in, l.check_out
      FROM room_stay_locks l
      WHERE l.status = 'active'
        AND l.room_id = r.room_id
        AND tstzrange(l.check_in, l.check_out, '[)')
            && tstzrange(r.check_in, r.check_out, '[)')
    LOOP
      overlap_payload := jsonb_build_array(
        jsonb_build_object(
          'source_id', r.id,
          'lock_kind', 'reservation',
          'check_in', r.check_in,
          'check_out', r.check_out
        ),
        jsonb_build_object(
          'source_id', peer.peer_id,
          'lock_kind', peer.lock_kind,
          'check_in', peer.check_in,
          'check_out', peer.check_out
        )
      );
      PERFORM movietelle_record_lock_conflict(
        r.room_id,
        r.id,
        peer.peer_id,
        overlap_payload
      );
      recorded := recorded + 1;
    END LOOP;
  END LOOP;

  RETURN recorded;
END;
$$;

CREATE OR REPLACE FUNCTION movietelle_prune_stale_inventory_conflicts()
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  removed integer;
BEGIN
  CREATE TEMP TABLE _movietelle_expected_conflict_ids (
    id text PRIMARY KEY
  ) ON COMMIT DROP;

  INSERT INTO _movietelle_expected_conflict_ids (id)
  SELECT movietelle_pair_conflict_id(a.id, b.id)
  FROM reservations a
  JOIN reservations b
    ON a.room_id = b.room_id
   AND a.id < b.id
   AND a.operational_status NOT IN ('cancelled', 'expired')
   AND b.operational_status NOT IN ('cancelled', 'expired')
   AND tstzrange(a.check_in, a.check_out, '[)')
       && tstzrange(b.check_in, b.check_out, '[)')
  ON CONFLICT DO NOTHING;

  INSERT INTO _movietelle_expected_conflict_ids (id)
  SELECT movietelle_pair_conflict_id(r.id, other.id)
  FROM reservations r
  JOIN reservations other
    ON other.id <> r.id
   AND other.room_id = r.room_id
   AND other.operational_status NOT IN ('cancelled', 'expired')
   AND r.operational_status NOT IN ('cancelled', 'expired')
   AND tstzrange(other.check_in, other.check_out, '[)')
       && tstzrange(r.check_in, r.check_out, '[)')
  WHERE NOT EXISTS (
    SELECT 1
    FROM room_stay_locks l
    WHERE l.source_id = r.id
      AND l.lock_kind = 'reservation'
      AND l.status = 'active'
  )
  ON CONFLICT DO NOTHING;

  INSERT INTO _movietelle_expected_conflict_ids (id)
  SELECT movietelle_pair_conflict_id(r.id, l.source_id)
  FROM reservations r
  JOIN room_stay_locks l
    ON l.status = 'active'
   AND l.room_id = r.room_id
   AND tstzrange(l.check_in, l.check_out, '[)')
       && tstzrange(r.check_in, r.check_out, '[)')
  WHERE r.operational_status NOT IN ('cancelled', 'expired')
    AND NOT EXISTS (
      SELECT 1
      FROM room_stay_locks active
      WHERE active.source_id = r.id
        AND active.lock_kind = 'reservation'
        AND active.status = 'active'
    )
  ON CONFLICT DO NOTHING;

  DELETE FROM room_stay_lock_inventory_conflicts c
  WHERE c.id LIKE 'rslc_pair_%'
    AND NOT EXISTS (
      SELECT 1
      FROM _movietelle_expected_conflict_ids e
      WHERE e.id = c.id
    );
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END;
$$;

CREATE OR REPLACE FUNCTION movietelle_backfill_missing_hold_locks()
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  h record;
  inserted_count integer := 0;
  hold_room_id text;
  hold_check_in timestamptz;
  hold_check_out timestamptz;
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
    hold_check_in := CASE
      WHEN h.payload->>'checkIn' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        THEN ((h.payload->>'checkIn') || 'T00:00:00+08:00')::timestamptz
      ELSE ((h.payload->>'checkIn') || ':00+08:00')::timestamptz
    END;
    hold_check_out := CASE
      WHEN h.payload->>'checkOut' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        THEN ((h.payload->>'checkOut') || 'T00:00:00+08:00')::timestamptz
      ELSE ((h.payload->>'checkOut') || ':00+08:00')::timestamptz
    END;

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
  END LOOP;

  RETURN inserted_count;
END;
$$;
