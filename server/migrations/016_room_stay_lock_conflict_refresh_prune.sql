-- Upgrade path for databases that applied 012 before prune-based refresh.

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