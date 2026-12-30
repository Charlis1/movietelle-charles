import { pool } from "../db.js";
import { HTTP_TEST_PREFIX } from "./tenancy-fixture.js";

export type StaffLifecycleFixture = {
  org: { id: string; slug: string };
  users: { staff: string; owner: string; ownerOtherOrg: string };
  property: string;
  roomType: string;
  room: string;
  guest: string;
  reservation: string;
  registration: string;
  reservationOtherOrg: string;
};

function id(label: string): string {
  return `${HTTP_TEST_PREFIX}lifecycle_${label}`;
}

export async function seedStaffLifecycleFixture(): Promise<StaffLifecycleFixture> {
  await cleanupStaffLifecycleFixture();

  const fixture: StaffLifecycleFixture = {
    org: { id: id("org"), slug: "http-staff-lifecycle-org" },
    users: {
      staff: id("staff"),
      owner: id("owner"),
      ownerOtherOrg: id("owner_b"),
    },
    property: id("prop"),
    roomType: id("rt"),
    room: id("room"),
    guest: id("guest"),
    reservation: id("res"),
    registration: id("reg"),
    reservationOtherOrg: id("res_other"),
  };

  const orgOther = id("org_b");

  await pool.query(
    `INSERT INTO organizations (id, slug, payload) VALUES
     ($1, $2, '{"name":"Lifecycle Org"}'::jsonb),
     ($3, $4, '{"name":"Other Org"}'::jsonb)`,
    [fixture.org.id, fixture.org.slug, orgOther, "http-staff-lifecycle-org-b"],
  );

  await pool.query(
    `INSERT INTO organization_members (user_id, organization_id, role) VALUES
     ($1, $2, 'staff'),
     ($3, $2, 'owner'),
     ($4, $5, 'owner')`,
    [
      fixture.users.staff,
      fixture.org.id,
      fixture.users.owner,
      fixture.users.ownerOtherOrg,
      orgOther,
    ],
  );

  await pool.query(
    `INSERT INTO properties (id, organization_id, payload) VALUES
     ($1, $2, '{"name":"Lifecycle Property","slug":"lifecycle-prop","releaseConditions":{}}'::jsonb),
     ($3, $4, '{"name":"Other Property","slug":"other-prop"}'::jsonb)`,
    [fixture.property, fixture.org.id, id("prop_b"), orgOther],
  );

  await pool.query(
    `INSERT INTO room_types (id, property_id, payload) VALUES
     ($1, $2, '{"name":"Studio","capacity":2,"baseRate":100,"sizeSqm":20}'::jsonb),
     ($3, $4, '{"name":"Studio B","capacity":2,"baseRate":100,"sizeSqm":20}'::jsonb)`,
    [fixture.roomType, fixture.property, id("rt_b"), id("prop_b")],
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
      id("room_b"),
      id("prop_b"),
      JSON.stringify({
        propertyId: id("prop_b"),
        roomTypeId: id("rt_b"),
        status: "available",
      }),
    ],
  );

  await pool.query(
    `INSERT INTO guests (id, organization_id, payload) VALUES
     ($1, $3, '{"fullName":"Lifecycle Guest","email":"lifecycle@guest.test"}'::jsonb),
     ($2, $4, '{"fullName":"Other Org Guest","email":"other@guest.test"}'::jsonb)`,
    [fixture.guest, id("guest_b"), fixture.org.id, orgOther],
  );

  const token = `${fixture.reservation}-portal`;
  await pool.query(
    `INSERT INTO reservations (
       id, token, guest_id, property_id, room_id, check_in, check_out,
       booking_status, operational_status, payload
     ) VALUES
     ($1, $2, $3, $4, $5, '2031-03-01T14:00+08', '2031-03-01T18:00+08', 'confirmed', 'not_started', $6::jsonb),
     ($7, $8, $9, $10, $11, '2031-03-01T14:00+08', '2031-03-01T18:00+08', 'confirmed', 'not_started',
      '{"registrationStatus":"submitted","operationalStatus":"not_started","paymentStatus":"paid","checkIn":"2031-03-01T14:00","checkOut":"2031-03-01T18:00"}'::jsonb)`,
    [
      fixture.reservation,
      token,
      fixture.guest,
      fixture.property,
      fixture.room,
      JSON.stringify({
        propertyId: fixture.property,
        roomId: fixture.room,
        guestId: fixture.guest,
        checkIn: "2031-03-01T14:00",
        checkOut: "2031-03-01T18:00",
        registrationStatus: "submitted",
        operationalStatus: "not_started",
        paymentStatus: "paid",
      }),
      fixture.reservationOtherOrg,
      `${fixture.reservationOtherOrg}-portal`,
      id("guest_b"),
      id("prop_b"),
      id("room_b"),
    ],
  );

  await pool.query(
    `INSERT INTO registrations (id, reservation_id, token, status, payload) VALUES
     ($1, $2, $3, 'submitted', '{"status":"submitted"}'::jsonb)`,
    [fixture.registration, fixture.reservation, token],
  );

  await pool.query(
    `INSERT INTO app_settings (id, payload) VALUES ($1, '{}'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [fixture.org.id],
  );

  return fixture;
}

export async function cleanupStaffLifecycleFixture(): Promise<void> {
  const prefix = `${HTTP_TEST_PREFIX}lifecycle_%`;
  await pool.query(
    `DELETE FROM registrations WHERE id LIKE $1 OR reservation_id LIKE $1`,
    [prefix],
  );
  await pool.query(`DELETE FROM reservations WHERE id LIKE $1`, [prefix]);
  await pool.query(`DELETE FROM guests WHERE id LIKE $1`, [prefix]);
  await pool.query(`DELETE FROM room_stay_locks WHERE source_id LIKE $1`, [
    prefix,
  ]);
  await pool.query(`DELETE FROM rooms WHERE id LIKE $1`, [prefix]);
  await pool.query(`DELETE FROM room_types WHERE id LIKE $1`, [prefix]);
  await pool.query(`DELETE FROM properties WHERE id LIKE $1`, [prefix]);
  await pool.query(
    `DELETE FROM organization_members
     WHERE organization_id LIKE $1 OR user_id LIKE $1`,
    [prefix],
  );
  await pool.query(`DELETE FROM app_settings WHERE id LIKE $1`, [prefix]);
  await pool.query(`DELETE FROM organizations WHERE id LIKE $1`, [prefix]);
}
