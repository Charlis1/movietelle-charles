-- Performance indexes for public catalog, marketplace search, booking lookups,
-- and tenant-scoped admin queries.

CREATE INDEX IF NOT EXISTS properties_organization_id_idx
  ON properties (organization_id);

CREATE INDEX IF NOT EXISTS room_types_property_id_idx
  ON room_types (property_id);

CREATE INDEX IF NOT EXISTS rooms_property_id_idx
  ON rooms (property_id);

CREATE INDEX IF NOT EXISTS reservations_property_checkout_idx
  ON reservations (property_id, check_out);

CREATE INDEX IF NOT EXISTS reservations_room_id_idx
  ON reservations (room_id);

CREATE INDEX IF NOT EXISTS reservations_guest_id_idx
  ON reservations (guest_id);

CREATE INDEX IF NOT EXISTS reservations_code_lower_idx
  ON reservations (lower(payload->>'code'));

CREATE INDEX IF NOT EXISTS reservations_confirmation_token_idx
  ON reservations ((payload->>'confirmationToken'))
  WHERE payload->>'confirmationToken' IS NOT NULL;

CREATE INDEX IF NOT EXISTS booking_holds_active_property_idx
  ON booking_holds ((payload->>'propertyId'))
  WHERE payload->>'status' = 'active';
