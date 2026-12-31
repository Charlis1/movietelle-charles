import { pool } from "../db.js";
import { HTTP_TEST_PREFIX } from "./tenancy-fixture.js";

export type BookingFixture = {
  org: { id: string; slug: string };
  orgB: { id: string; slug: string };
  property: string;
  roomType: string;
  room: string;
  propertyB: string;
  roomTypeB: string;
  roomB: string;
  checkIn: string;
  checkOut: string;
};

function id(label: string): string {
  return `${HTTP_TEST_PREFIX}book_${label}`;
}

export function bookingStayDates(): { checkIn: string; checkOut: string } {
  const checkIn = "2032-08-10T14:00";
  const checkOut = "2032-08-10T18:00";
  return { checkIn, checkOut };
}

export async function seedBookingFixture(): Promise<BookingFixture> {
  const prior = await pool.query<{ id: string }>(
    `SELECT id FROM properties WHERE id LIKE $1`,
    [`${HTTP_TEST_PREFIX}book_%`],
  );
  for (const row of prior.rows) {
    const roomRow = await pool.query<{ id: string }>(
      `SELECT id FROM rooms WHERE property_id = $1 LIMIT 1`,
      [row.id],
    );
    await cleanupBookingFixture({
      property: row.id,
      room: roomRow.rows[0]?.id,
    });
  }
  await cleanupBookingFixture();
  const { checkIn, checkOut } = bookingStayDates();

  const fixture: BookingFixture = {
    org: { id: id("org_a"), slug: "http-booking-org-a" },
    orgB: { id: id("org_b"), slug: "http-booking-org-b" },
    property: id("prop"),
    roomType: id("rt"),
    room: id("room"),
    propertyB: id("prop_b"),
    roomTypeB: id("rt_b"),
    roomB: id("room_b"),
    checkIn,
    checkOut,
  };

  await pool.query(
    `INSERT INTO organizations (id, slug, payload) VALUES
     ($1, $2, '{"name":"Booking Org A","listed":true,"listingStatus":"approved"}'::jsonb),
     ($3, $4, '{"name":"Booking Org B","listed":true,"listingStatus":"approved"}'::jsonb)`,
    [fixture.org.id, fixture.org.slug, fixture.orgB.id, fixture.orgB.slug],
  );

  await pool.query(
    `INSERT INTO properties (id, organization_id, payload) VALUES
     ($1, $2, $3::jsonb),
     ($4, $5, $6::jsonb)`,
    [
      fixture.property,
      fixture.org.id,
      JSON.stringify({
        name: "Booking Property",
        slug: "booking-prop",
        listingStatus: "approved",
        listed: true,
      }),
      fixture.propertyB,
      fixture.orgB.id,
      JSON.stringify({
        name: "Booking Property B",
        slug: "booking-prop-b",
        listingStatus: "approved",
        listed: true,
      }),
    ],
  );

  await pool.query(
    `INSERT INTO room_types (id, property_id, payload) VALUES
     ($1, $2, $3::jsonb),
     ($4, $5, $6::jsonb)`,
    [
      fixture.roomType,
      fixture.property,
      JSON.stringify({
        name: "Queen",
        capacity: 2,
        baseRate: 1500,
        sizeSqm: 22,
        propertyId: fixture.property,
      }),
      fixture.roomTypeB,
      fixture.propertyB,
      JSON.stringify({
        name: "Queen B",
        capacity: 2,
        baseRate: 1800,
        sizeSqm: 24,
        propertyId: fixture.propertyB,
      }),
    ],
  );

  await pool.query(
    `INSERT INTO rooms (id, property_id, payload) VALUES
     ($1, $2, $3::jsonb),
     ($4, $5, $6::jsonb)`,
    [
      fixture.room,
      fixture.property,
      JSON.stringify({
        propertyId: fixture.property,
        roomTypeId: fixture.roomType,
        status: "available",
      }),
      fixture.roomB,
      fixture.propertyB,
      JSON.stringify({
        propertyId: fixture.propertyB,
        roomTypeId: fixture.roomTypeB,
        status: "available",
      }),
    ],
  );

  await pool.query(
    `INSERT INTO app_settings (id, payload) VALUES
     ($1, $3::jsonb),
     ($2, $3::jsonb)
     ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
    [
      fixture.org.id,
      fixture.orgB.id,
      JSON.stringify({
        propertyName: "Booking Property",
        holdMinutes: 15,
        taxRatePercent: 0,
        depositPolicy: "percentage",
        depositValue: 50,
      }),
    ],
  );

  return fixture;
}

export async function cleanupBookingFixture(
  scoped?: Pick<BookingFixture, "property" | "room">,
): Promise<void> {
  if (scoped?.property) {
    await pool.query(
      `DELETE FROM payment_transactions
       WHERE payload->>'reservationId' IN (
         SELECT id FROM reservations WHERE property_id = $1
       )`,
      [scoped.property],
    );
    await pool.query(
      `DELETE FROM payments
       WHERE reservation_id IN (
         SELECT id FROM reservations WHERE property_id = $1
       )`,
      [scoped.property],
    );
    await pool.query(
      `DELETE FROM registrations
       WHERE reservation_id IN (
         SELECT id FROM reservations WHERE property_id = $1
       )`,
      [scoped.property],
    );
    const guestRows = await pool.query<{ guest_id: string }>(
      `SELECT DISTINCT guest_id FROM reservations WHERE property_id = $1`,
      [scoped.property],
    );
    await pool.query(`DELETE FROM reservations WHERE property_id = $1`, [
      scoped.property,
    ]);
    if (guestRows.rows.length > 0) {
      await pool.query(
        `DELETE FROM guests
         WHERE id = ANY($1::text[])
           AND NOT EXISTS (SELECT 1 FROM reservations r WHERE r.guest_id = guests.id)`,
        [guestRows.rows.map((row) => row.guest_id)],
      );
    }
    await pool.query(
      `DELETE FROM activities
       WHERE payload->>'reservationId' IN (
         SELECT id FROM reservations WHERE property_id = $1
       )`,
      [scoped.property],
    );
    await pool.query(
      `DELETE FROM booking_attempts WHERE payload->>'propertyId' = $1`,
      [scoped.property],
    );
    await pool.query(
      `DELETE FROM booking_holds WHERE payload->>'propertyId' = $1`,
      [scoped.property],
    );
  }
  if (scoped?.room) {
    await pool.query(`DELETE FROM room_stay_locks WHERE room_id = $1`, [
      scoped.room,
    ]);
  }

  const prefix = `${HTTP_TEST_PREFIX}book_%`;
  await pool.query(
    `DELETE FROM payment_transactions WHERE id LIKE $1 OR payload->>'attemptId' LIKE $1`,
    [prefix],
  );
  await pool.query(`DELETE FROM payments WHERE id LIKE $1`, [prefix]);
  await pool.query(`DELETE FROM activities WHERE id LIKE $1`, [prefix]);
  await pool.query(`DELETE FROM registrations WHERE reservation_id LIKE $1`, [
    prefix,
  ]);
  await pool.query(`DELETE FROM reservations WHERE id LIKE $1`, [prefix]);
  await pool.query(
    `DELETE FROM reservations
     WHERE property_id IN (SELECT id FROM properties WHERE id LIKE $1)`,
    [prefix],
  );
  await pool.query(`DELETE FROM guests WHERE id LIKE $1`, [prefix]);
  await pool.query(
    `DELETE FROM guests
     WHERE organization_id IN (SELECT id FROM organizations WHERE id LIKE $1)
       AND NOT EXISTS (SELECT 1 FROM reservations r WHERE r.guest_id = guests.id)`,
    [prefix],
  );
  await pool.query(`DELETE FROM booking_attempts WHERE id LIKE $1`, [prefix]);
  await pool.query(`DELETE FROM booking_holds WHERE id LIKE $1`, [prefix]);
  await pool.query(
    `DELETE FROM room_stay_locks WHERE source_id LIKE $1 OR id LIKE $1`,
    [prefix],
  );
  await pool.query(`DELETE FROM rooms WHERE id LIKE $1`, [prefix]);
  await pool.query(`DELETE FROM room_types WHERE id LIKE $1`, [prefix]);
  await pool.query(`DELETE FROM properties WHERE id LIKE $1`, [prefix]);
  await pool.query(`DELETE FROM app_settings WHERE id LIKE $1`, [prefix]);
  await pool.query(
    `DELETE FROM organization_members WHERE organization_id LIKE $1`,
    [prefix],
  );
  await pool.query(`DELETE FROM organizations WHERE id LIKE $1`, [prefix]);
}

export function sampleBookingGuest(email: string) {
  return {
    fullName: "Booking Tester",
    email,
    phone: "+639170000000",
    address: "1 Test St",
    city: "Manila",
    country: "PH",
  };
}

export function beginBookingBody(
  fixture: BookingFixture,
  email = "booker@http-test.local",
) {
  return {
    roomTypeId: fixture.roomType,
    checkIn: fixture.checkIn,
    checkOut: fixture.checkOut,
    adults: 2,
    children: 0,
    guest: sampleBookingGuest(email),
    additionalGuests: [],
    specialRequests: "",
    paymentOption: "full" as const,
    method: "GCash" as const,
  };
}
