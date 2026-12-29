-- Who placed a checkout hold, as SHA-256 hashes, so active holds can be capped
-- per email and per IP. Null for reservations and for holds made before this.
ALTER TABLE room_stay_locks
  ADD COLUMN IF NOT EXISTS holder_email_hash text,
  ADD COLUMN IF NOT EXISTS holder_ip_hash text;

CREATE INDEX IF NOT EXISTS room_stay_locks_active_holder_email_idx
  ON room_stay_locks (holder_email_hash)
  WHERE status = 'active' AND lock_kind = 'hold';

CREATE INDEX IF NOT EXISTS room_stay_locks_active_holder_ip_idx
  ON room_stay_locks (holder_ip_hash)
  WHERE status = 'active' AND lock_kind = 'hold';
