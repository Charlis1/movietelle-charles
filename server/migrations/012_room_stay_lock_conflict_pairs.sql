CREATE OR REPLACE FUNCTION movietelle_purge_legacy_conflict_audit_rows()
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  removed integer;
BEGIN
  DELETE FROM room_stay_lock_inventory_conflicts
  WHERE id NOT LIKE 'rslc_pair_%'
    AND id NOT LIKE 'rslc_hold_block_%';
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END;
$$;

SELECT movietelle_purge_legacy_conflict_audit_rows();

CREATE TABLE IF NOT EXISTS room_stay_lock_inventory_conflicts (
  id text PRIMARY KEY,
  room_id text NOT NULL,
  overlapping_sources jsonb NOT NULL DEFAULT '[]'::jsonb,
  remediation text NOT NULL,
  detected_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT room_stay_lock_inventory_conflicts_id_pair_chk CHECK (
    id ~ '^rslc_pair_.+__.+$' OR id ~ '^rslc_hold_block_.+'
  )
);

ALTER TABLE room_stay_lock_inventory_conflicts
  DROP COLUMN IF EXISTS source_id,
  DROP COLUMN IF EXISTS source_kind,
  DROP COLUMN IF EXISTS check_in,
  DROP COLUMN IF EXISTS check_out;

ALTER TABLE room_stay_lock_inventory_conflicts
  DROP CONSTRAINT IF EXISTS room_stay_lock_inventory_conflicts_id_pair_chk;

ALTER TABLE room_stay_lock_inventory_conflicts
  ADD CONSTRAINT room_stay_lock_inventory_conflicts_id_pair_chk CHECK (
    id ~ '^rslc_pair_.+__.+$' OR id ~ '^rslc_hold_block_.+'
  );

CREATE INDEX IF NOT EXISTS room_stay_lock_inventory_conflicts_room_idx
  ON room_stay_lock_inventory_conflicts (room_id);

CREATE OR REPLACE FUNCTION movietelle_pair_conflict_id(
  p_source_id_a text,
  p_source_id_b text
) RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT
    'rslc_pair_'
    || LEAST(p_source_id_a, p_source_id_b)
    || '__'
    || GREATEST(p_source_id_a, p_source_id_b);
$$;

CREATE OR REPLACE FUNCTION movietelle_record_lock_conflict(
  p_room_id text,
  p_source_id_a text,
  p_source_id_b text,
  p_overlapping jsonb
) RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO room_stay_lock_inventory_conflicts (
    id,
    room_id,
    overlapping_sources,
    remediation
  ) VALUES (
    movietelle_pair_conflict_id(p_source_id_a, p_source_id_b),
    p_room_id,
    COALESCE(p_overlapping, '[]'::jsonb),
    'Reconcile overlapping inventory: set one stay to operational_status cancelled/expired, '
      || 'adjust check-in/check-out dates, or reassign room_id. '
      || 'Then SELECT movietelle_sync_inventory_locks(); '
      || 'SELECT movietelle_assert_inventory_lock_coverage();'
  )
  ON CONFLICT (id) DO UPDATE SET
    room_id = EXCLUDED.room_id,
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
        AND daterange(other.check_in, other.check_out, '[)')
            && daterange(r.check_in, r.check_out, '[)')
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
        AND daterange(l.check_in, l.check_out, '[)')
            && daterange(r.check_in, r.check_out, '[)')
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
   AND daterange(a.check_in, a.check_out, '[)')
       && daterange(b.check_in, b.check_out, '[)')
  ON CONFLICT DO NOTHING;

  INSERT INTO _movietelle_expected_conflict_ids (id)
  SELECT movietelle_pair_conflict_id(r.id, other.id)
  FROM reservations r
  JOIN reservations other
    ON other.id <> r.id
   AND other.room_id = r.room_id
   AND other.operational_status NOT IN ('cancelled', 'expired')
   AND r.operational_status NOT IN ('cancelled', 'expired')
   AND daterange(other.check_in, other.check_out, '[)')
       && daterange(r.check_in, r.check_out, '[)')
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
   AND daterange(l.check_in, l.check_out, '[)')
       && daterange(r.check_in, r.check_out, '[)')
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

CREATE OR REPLACE FUNCTION movietelle_refresh_inventory_conflicts()
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  total integer := 0;
BEGIN
  PERFORM movietelle_prune_stale_inventory_conflicts();
  total := movietelle_detect_reservation_overlap_conflicts();
  total := total + movietelle_backfill_inventory_conflicts();
  RETURN total;
END;
$$;

CREATE OR REPLACE FUNCTION movietelle_backfill_missing_reservation_locks()
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  r record;
  inserted_count integer := 0;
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
  END LOOP;

  RETURN inserted_count;
END;
$$;

CREATE OR REPLACE FUNCTION movietelle_sync_inventory_locks()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM movietelle_backfill_missing_hold_locks();
  PERFORM movietelle_backfill_missing_reservation_locks();
  PERFORM movietelle_refresh_inventory_conflicts();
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
      'room_stay_lock_inventory_conflicts. Reconcile overlapping stays, then '
      'SELECT movietelle_sync_inventory_locks(); and re-apply the assert migration.',
      conflict_count;
  END IF;

  IF missing_reservations > 0 THEN
    RAISE EXCEPTION
      'room_stay_lock backfill incomplete: % blocking reservation(s) lack an active lock. '
      'Run SELECT movietelle_sync_inventory_locks(); then re-apply the assert migration.',
      missing_reservations;
  END IF;
END;
$$;