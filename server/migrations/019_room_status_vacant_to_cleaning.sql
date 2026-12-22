-- Check-out used to set rooms to "vacant", which is not a valid room status
-- (ready, occupied, cleaning, maintenance, blocked). A room that has just been
-- checked out is waiting for housekeeping, so move those rooms to "cleaning".
UPDATE rooms
SET payload = jsonb_set(payload, '{status}', '"cleaning"')
WHERE payload->>'status' = 'vacant';
