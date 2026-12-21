DO $$
BEGIN
  CREATE EXTENSION btree_gist;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN unique_violation THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS room_stay_locks (
  id text PRIMARY KEY,
  room_id text NOT NULL REFERENCES rooms (id) ON DELETE CASCADE,
  check_in date NOT NULL,
  check_out date NOT NULL,
  lock_kind text NOT NULL CHECK (lock_kind IN ('hold', 'reservation')),
  source_id text NOT NULL,
  status text NOT NULL CHECK (
    status IN ('active', 'released', 'converted', 'expired')
  ),
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT room_stay_locks_dates_valid CHECK (check_out > check_in)
);

CREATE UNIQUE INDEX IF NOT EXISTS room_stay_locks_source_id_idx
  ON room_stay_locks (source_id);

ALTER TABLE room_stay_locks
  DROP CONSTRAINT IF EXISTS room_stay_locks_no_active_overlap;

ALTER TABLE room_stay_locks
  ADD CONSTRAINT room_stay_locks_no_active_overlap
  EXCLUDE USING gist (
    room_id WITH =,
    daterange(check_in, check_out, '[)') WITH &&
  )
  WHERE (status = 'active');

CREATE INDEX IF NOT EXISTS room_stay_locks_active_hold_expiry_idx
  ON room_stay_locks (expires_at)
  WHERE status = 'active' AND lock_kind = 'hold';

INSERT INTO room_stay_locks (
  id,
  room_id,
  check_in,
  check_out,
  lock_kind,
  source_id,
  status,
  expires_at
)
SELECT
  'rsl_res_' || r.id,
  r.room_id,
  r.check_in,
  r.check_out,
  'reservation',
  r.id,
  'active',
  NULL
FROM reservations r
WHERE r.operational_status NOT IN ('cancelled', 'expired')
  AND NOT EXISTS (
    SELECT 1
    FROM room_stay_locks existing
    WHERE existing.status = 'active'
      AND existing.room_id = r.room_id
      AND daterange(existing.check_in, existing.check_out, '[)')
          && daterange(r.check_in, r.check_out, '[)')
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO room_stay_locks (
  id,
  room_id,
  check_in,
  check_out,
  lock_kind,
  source_id,
  status,
  expires_at
)
SELECT
  'rsl_hold_' || bh.id,
  bh.payload->>'roomId',
  (bh.payload->>'checkIn')::date,
  (bh.payload->>'checkOut')::date,
  'hold',
  bh.id,
  'active',
  (bh.payload->>'expiresAt')::timestamptz
FROM booking_holds bh
WHERE bh.payload->>'status' = 'active'
  AND (bh.payload->>'expiresAt')::timestamptz > now()
  AND bh.payload->>'roomId' IS NOT NULL
  AND bh.payload->>'checkIn' IS NOT NULL
  AND bh.payload->>'checkOut' IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM room_stay_locks existing
    WHERE existing.status = 'active'
      AND existing.room_id = bh.payload->>'roomId'
      AND daterange(existing.check_in, existing.check_out, '[)')
          && daterange(
            (bh.payload->>'checkIn')::date,
            (bh.payload->>'checkOut')::date,
            '[)'
          )
  )
ON CONFLICT (id) DO NOTHING;