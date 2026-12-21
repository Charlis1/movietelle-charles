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

ALTER TABLE room_stay_lock_inventory_conflicts
  DROP CONSTRAINT IF EXISTS room_stay_lock_inventory_conflicts_id_pair_chk;

ALTER TABLE room_stay_lock_inventory_conflicts
  ADD CONSTRAINT room_stay_lock_inventory_conflicts_id_pair_chk CHECK (
    id ~ '^rslc_pair_.+__.+$' OR id ~ '^rslc_hold_block_.+'
  );