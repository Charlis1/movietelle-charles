import { pool } from "../db.js";

export const HTTP_TEST_PREFIX = "http_sec_";

export type TenancyFixture = {
  orgA: { id: string; slug: string };
  orgB: { id: string; slug: string };
  users: {
    ownerA: string;
    adminA: string;
    staffA: string;
    ownerB: string;
    platform: string;
  };
  propertyA: string;
  propertyB: string;
  roomA: string;
  roomB: string;
  guestA: string;
  guestB: string;
  reservationA: string;
  reservationB: string;
  paymentA: string;
  blockA: string;
  blockB: string;
  taskA: string;
  roomTypeA: string;
  roomTypeB: string;
  registrationA: string;
};

function id(label: string): string {
  return `${HTTP_TEST_PREFIX}${label}`;
}

export function fixedTenancyFixtureIds(): TenancyFixture {
  return {
    orgA: { id: id("org_a"), slug: "http-sec-org-a" },
    orgB: { id: id("org_b"), slug: "http-sec-org-b" },
    users: {
      ownerA: id("user_owner_a"),
      adminA: id("user_admin_a"),
      staffA: id("user_staff_a"),
      ownerB: id("user_owner_b"),
      platform: id("user_platform"),
    },
    propertyA: id("prop_a"),
    propertyB: id("prop_b"),
    roomA: id("room_a"),
    roomB: id("room_b"),
    guestA: id("guest_a"),
    guestB: id("guest_b"),
    reservationA: id("res_a"),
    reservationB: id("res_b"),
    paymentA: id("pay_a"),
    blockA: id("block_a"),
    blockB: id("block_b"),
    taskA: id("task_a"),
    roomTypeA: id("rt_a"),
    roomTypeB: id("rt_b"),
    registrationA: id("reg_a"),
  };
}

export async function seedTenancyFixture(): Promise<TenancyFixture> {
  await cleanupTenancyFixture(fixedTenancyFixtureIds()).catch(() => {});

  const fixture: TenancyFixture = {
    orgA: { id: id("org_a"), slug: "http-sec-org-a" },
    orgB: { id: id("org_b"), slug: "http-sec-org-b" },
    users: {
      ownerA: id("user_owner_a"),
      adminA: id("user_admin_a"),
      staffA: id("user_staff_a"),
      ownerB: id("user_owner_b"),
      platform: id("user_platform"),
    },
    propertyA: id("prop_a"),
    propertyB: id("prop_b"),
    roomA: id("room_a"),
    roomB: id("room_b"),
    guestA: id("guest_a"),
    guestB: id("guest_b"),
    reservationA: id("res_a"),
    reservationB: id("res_b"),
    paymentA: id("pay_a"),
    blockA: id("block_a"),
    blockB: id("block_b"),
    taskA: id("task_a"),
    roomTypeA: id("rt_a"),
    roomTypeB: id("rt_b"),
    registrationA: id("reg_a"),
  };

  await pool.query(
    `INSERT INTO organizations (id, slug, payload) VALUES
     ($1, $2, '{"name":"Org A"}'::jsonb),
     ($3, $4, '{"name":"Org B"}'::jsonb)`,
    [fixture.orgA.id, fixture.orgA.slug, fixture.orgB.id, fixture.orgB.slug],
  );

  const members: [string, string, string][] = [
    [fixture.users.ownerA, fixture.orgA.id, "owner"],
    [fixture.users.adminA, fixture.orgA.id, "admin"],
    [fixture.users.staffA, fixture.orgA.id, "staff"],
    [fixture.users.ownerB, fixture.orgB.id, "owner"],
  ];
  for (const [userId, organizationId, role] of members) {
    await pool.query(
      `INSERT INTO organization_members (user_id, organization_id, role)
       VALUES ($1, $2, $3)`,
      [userId, organizationId, role],
    );
  }

  await pool.query(
    `INSERT INTO properties (id, organization_id, payload) VALUES
     ($1, $2, '{"name":"Property A","slug":"prop-a"}'::jsonb),
     ($3, $4, '{"name":"Property B","slug":"prop-b"}'::jsonb)`,
    [fixture.propertyA, fixture.orgA.id, fixture.propertyB, fixture.orgB.id],
  );

  await pool.query(
    `INSERT INTO room_types (id, property_id, payload) VALUES
     ($1, $2, '{"name":"Type A","capacity":2,"baseRate":100,"sizeSqm":20}'::jsonb),
     ($3, $4, '{"name":"Type B","capacity":2,"baseRate":200,"sizeSqm":25}'::jsonb)`,
    [
      fixture.roomTypeA,
      fixture.propertyA,
      fixture.roomTypeB,
      fixture.propertyB,
    ],
  );

  await pool.query(
    `INSERT INTO rooms (id, property_id, payload) VALUES ($1, $2, $3::jsonb), ($4, $5, $6::jsonb)`,
    [
      fixture.roomA,
      fixture.propertyA,
      JSON.stringify({
        propertyId: fixture.propertyA,
        roomTypeId: fixture.roomTypeA,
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
    `INSERT INTO guests (id, organization_id, payload) VALUES
     ($1, $3, '{"fullName":"Guest A","email":"a@http-sec.test"}'::jsonb),
     ($2, $4, '{"fullName":"Guest B","email":"b@http-sec.test"}'::jsonb)`,
    [fixture.guestA, fixture.guestB, fixture.orgA.id, fixture.orgB.id],
  );

  await pool.query(
    `INSERT INTO reservations (
       id, token, guest_id, property_id, room_id, check_in, check_out,
       booking_status, operational_status, payload
     ) VALUES
     ($1, $2, $3, $4, $5, '2030-06-01', '2030-06-05', 'confirmed', 'not_started',
      '{"totalAmount":1000,"paymentStatus":"pending"}'::jsonb),
     ($6, $7, $8, $9, $10, '2030-06-01', '2030-06-05', 'confirmed', 'not_started',
      '{"totalAmount":2000,"paymentStatus":"pending"}'::jsonb)`,
    [
      fixture.reservationA,
      `${fixture.reservationA}-token`,
      fixture.guestA,
      fixture.propertyA,
      fixture.roomA,
      fixture.reservationB,
      `${fixture.reservationB}-token`,
      fixture.guestB,
      fixture.propertyB,
      fixture.roomB,
    ],
  );

  const regToken = `${fixture.reservationA}-token`;
  const documentKey = `registrations/${regToken}/http-sec-id.pdf`;
  await pool.query(
    `INSERT INTO registrations (id, reservation_id, token, status, payload) VALUES
     ($1, $2, $3, 'submitted', $4::jsonb)`,
    [
      fixture.registrationA,
      fixture.reservationA,
      regToken,
      JSON.stringify({
        identification: {
          documentKey,
          documentName: "passport.pdf",
        },
      }),
    ],
  );

  await pool.query(
    `INSERT INTO payments (id, reservation_id, payload) VALUES
     ($1, $2, '{"id":"${fixture.paymentA}","reservationId":"${fixture.reservationA}","status":"pending","amount":500}'::jsonb)`,
    [fixture.paymentA, fixture.reservationA],
  );

  await pool.query(
    `INSERT INTO room_blocks (id, room_id, starts_on, ends_on, reason) VALUES
     ($1, $2, '2030-09-01', '2030-09-05', 'http test a'),
     ($3, $4, '2030-09-01', '2030-09-05', 'http test b')`,
    [fixture.blockA, fixture.roomA, fixture.blockB, fixture.roomB],
  );

  await pool.query(
    `INSERT INTO staff_tasks (id, payload) VALUES
     ($1, '{"id":"${fixture.taskA}","roomId":"${fixture.roomA}","status":"open","title":"Turnover"}'::jsonb)`,
    [fixture.taskA],
  );

  await pool.query(
    `INSERT INTO app_settings (id, payload) VALUES
     ($1, '{"propertyName":"Org A Settings"}'::jsonb),
     ($2, '{"propertyName":"Org B Settings"}'::jsonb)
     ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload`,
    [fixture.orgA.id, fixture.orgB.id],
  );

  return fixture;
}

export async function cleanupTenancyFixture(
  fixture: TenancyFixture,
): Promise<void> {
  await pool.query("DELETE FROM staff_tasks WHERE id = $1", [fixture.taskA]);
  await pool.query("DELETE FROM room_blocks WHERE id = ANY($1::text[])", [
    [fixture.blockA, fixture.blockB],
  ]);
  await pool.query("DELETE FROM payments WHERE id = $1", [fixture.paymentA]);
  await pool.query("DELETE FROM registrations WHERE id = $1", [
    fixture.registrationA,
  ]);
  await pool.query("DELETE FROM reservations WHERE id = ANY($1::text[])", [
    [fixture.reservationA, fixture.reservationB],
  ]);
  await pool.query("DELETE FROM guests WHERE id = ANY($1::text[])", [
    [fixture.guestA, fixture.guestB],
  ]);
  await pool.query("DELETE FROM rooms WHERE id = ANY($1::text[])", [
    [fixture.roomA, fixture.roomB],
  ]);
  await pool.query("DELETE FROM room_types WHERE id = ANY($1::text[])", [
    [fixture.roomTypeA, fixture.roomTypeB],
  ]);
  await pool.query("DELETE FROM properties WHERE id = ANY($1::text[])", [
    [fixture.propertyA, fixture.propertyB],
  ]);
  await pool.query(
    `DELETE FROM organization_members
     WHERE organization_id = ANY($1::text[])`,
    [[fixture.orgA.id, fixture.orgB.id]],
  );
  await pool.query("DELETE FROM app_settings WHERE id = ANY($1::text[])", [
    [fixture.orgA.id, fixture.orgB.id],
  ]);
  await pool.query("DELETE FROM organizations WHERE id = ANY($1::text[])", [
    [fixture.orgA.id, fixture.orgB.id],
  ]);
}
