import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { after, before, describe, it } from "node:test";

const serverRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");
config({ path: join(serverRoot, ".env.local") });

const databaseUrl = process.env.DATABASE_URL?.trim();
const requireDatabaseTests =
  process.env.CI === "true" || process.env.MOVIETELLE_REQUIRE_DB_TESTS === "1";

const PREFIX = "repo_guard_";

function id(label: string): string {
  return `${PREFIX}${label}`;
}

async function cleanupFixture() {
  const { pool } = await import("../db.js");
  await pool.query(
    `DELETE FROM room_stay_locks WHERE room_id = $1 OR source_id LIKE $2`,
    [id("room"), `${PREFIX}%`],
  );
  await pool.query(`DELETE FROM registrations WHERE reservation_id LIKE $1`, [
    `${PREFIX}%`,
  ]);
  await pool.query(`DELETE FROM reservations WHERE id LIKE $1`, [`${PREFIX}%`]);
  await pool.query(`DELETE FROM guests WHERE id LIKE $1`, [`${PREFIX}%`]);
  await pool.query(`DELETE FROM rooms WHERE id LIKE $1`, [`${PREFIX}%`]);
  await pool.query(`DELETE FROM properties WHERE id LIKE $1`, [`${PREFIX}%`]);
  await pool.query(`DELETE FROM organizations WHERE id LIKE $1`, [
    `${PREFIX}%`,
  ]);
}

if (!databaseUrl) {
  describe("repository guards (integration)", () => {
    it("requires DATABASE_URL when CI or MOVIETELLE_REQUIRE_DB_TESTS is set", () => {
      if (requireDatabaseTests) {
        assert.fail(
          "DATABASE_URL must be set for repository integration tests in CI.",
        );
      }
    });
  });
} else {
  const { pool } = await import("../db.js");
  const {
    ReservationTransitionConflict,
    loadStaffReservation,
    saveConfirmArrival,
    saveReservationAndRegistration,
  } = await import("./staff-reservations.js");
  const { completeReservationCheckout } = await import(
    "./shared-reservation-checkout.js"
  );

  before(async () => {
    const { prepareDatabase } = await import("../db/prepare.js");
    await prepareDatabase();
    await cleanupFixture();
  });

  after(async () => {
    await cleanupFixture();
  });

  async function seedReservation(label: string, operationalStatus: string) {
    const orgId = id("org");
    const propertyId = id("prop");
    const roomId = id("room");
    const guestId = id("guest");
    const reservationId = id(label);
    const registrationId = id(`reg_${label}`);
    await pool.query(
      `INSERT INTO organizations (id, slug, payload) VALUES ($1, $2, '{}'::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [orgId, `${orgId}-slug`],
    );
    await pool.query(
      `INSERT INTO properties (id, organization_id, payload) VALUES ($1, $2, '{}'::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [propertyId, orgId],
    );
    await pool.query(
      `INSERT INTO rooms (id, property_id, payload) VALUES ($1, $2, $3::jsonb)
       ON CONFLICT (id) DO UPDATE SET payload = $3::jsonb`,
      [roomId, propertyId, JSON.stringify({ status: "available" })],
    );
    await pool.query(
      `INSERT INTO guests (id, organization_id, payload) VALUES ($1, $2, '{}'::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [guestId, orgId],
    );
    await pool.query(
      `INSERT INTO reservations
         (id, token, guest_id, property_id, room_id, check_in, check_out,
          booking_status, operational_status, payload)
       VALUES ($1, $2, $3, $4, $5, '2032-09-10T14:00+08', '2032-09-10T18:00+08', 'confirmed', $6, $7::jsonb)`,
      [
        reservationId,
        `${reservationId}-token`,
        guestId,
        propertyId,
        roomId,
        operationalStatus,
        JSON.stringify({
          id: reservationId,
          operationalStatus,
          checkIn: "2032-09-10T14:00",
          checkOut: "2032-09-10T18:00",
        }),
      ],
    );
    await pool.query(
      `INSERT INTO registrations (id, reservation_id, token, status, payload)
       VALUES ($1, $2, $3, 'submitted', '{"status":"submitted"}'::jsonb)`,
      [registrationId, reservationId, `${reservationId}-token`],
    );
    const row = await loadStaffReservation(reservationId, orgId);
    assert.ok(row, "seeded staff reservation should be visible");
    return row;
  }

  describe("repository guards (integration)", () => {
    it("saveReservationAndRegistration commits both rows on matching statuses", async () => {
      const row = await seedReservation("match", "under_review");
      await saveReservationAndRegistration({
        row,
        operationalStatus: "under_review",
        reservation: {
          ...row.reservation_payload,
          registrationStatus: "approved",
        },
        registration: { status: "approved" },
        registrationStatusToSet: "approved",
        expectedRegistrationStatus: "submitted",
      });
      const updated = await loadStaffReservation(row.reservation_id, id("org"));
      assert.equal(updated?.operational_status, "under_review");
      assert.equal(updated?.reservation_payload.registrationStatus, "approved");
      assert.equal(updated?.registration_status, "approved");
    });

    it("saveReservationAndRegistration rejects a stale operational status", async () => {
      const row = await seedReservation("stale_op", "under_review");
      await pool.query(
        `UPDATE reservations SET operational_status = 'approved' WHERE id = $1`,
        [row.reservation_id],
      );
      await assert.rejects(
        () =>
          saveReservationAndRegistration({
            row,
            operationalStatus: "ready_for_arrival",
            reservation: {
              ...row.reservation_payload,
              operationalStatus: "ready_for_arrival",
            },
            registration: { status: "approved" },
            registrationStatusToSet: "approved",
            expectedRegistrationStatus: "submitted",
          }),
        ReservationTransitionConflict,
      );
      const afterRow = await loadStaffReservation(
        row.reservation_id,
        id("org"),
      );
      assert.equal(afterRow?.operational_status, "approved");
      assert.equal(afterRow?.registration_status, "submitted");
    });

    it("saveReservationAndRegistration rolls back when registration status is stale", async () => {
      const row = await seedReservation("stale_reg", "under_review");
      await pool.query(
        `UPDATE registrations SET status = 'in_progress' WHERE id = $1`,
        [row.registration_id],
      );
      await assert.rejects(
        () =>
          saveReservationAndRegistration({
            row,
            operationalStatus: "under_review",
            reservation: {
              ...row.reservation_payload,
              registrationStatus: "approved",
            },
            registration: { status: "approved" },
            registrationStatusToSet: "approved",
            expectedRegistrationStatus: "submitted",
          }),
        ReservationTransitionConflict,
      );
      const afterRow = await loadStaffReservation(
        row.reservation_id,
        id("org"),
      );
      assert.equal(afterRow?.operational_status, "under_review");
      assert.equal(afterRow?.registration_status, "in_progress");
    });

    it("saveConfirmArrival rejects a stale status without touching the room", async () => {
      const row = await seedReservation("stale_arrival", "ready_for_arrival");
      await pool.query(
        `UPDATE reservations SET operational_status = 'in_progress' WHERE id = $1`,
        [row.reservation_id],
      );
      await assert.rejects(
        () =>
          saveConfirmArrival({
            row,
            operationalStatus: "checked_in",
            reservation: {
              ...row.reservation_payload,
              operationalStatus: "checked_in",
            },
            roomPayload: { status: "occupied" },
          }),
        ReservationTransitionConflict,
      );
      const room = await pool.query<{ payload: Record<string, unknown> }>(
        `SELECT payload FROM rooms WHERE id = $1`,
        [row.room_id],
      );
      assert.equal(room.rows[0].payload.status, "available");
    });

    it("completeReservationCheckout rejects a stale status", async () => {
      const row = await seedReservation("stale_checkout", "ready_for_arrival");
      await assert.rejects(
        () =>
          completeReservationCheckout({
            reservationId: row.reservation_id,
            roomId: row.room_id,
            expectedOperationalStatus: "checked_in",
            checkIn: "2032-09-10T14:00",
            checkOut: "2032-09-10T18:00",
            reservation: {
              ...row.reservation_payload,
              operationalStatus: "checked_out",
            },
            roomPayload: { status: "cleaning" },
          }),
        /RESERVATION_TRANSITION_CONFLICT/,
      );
      const afterRow = await loadStaffReservation(
        row.reservation_id,
        id("org"),
      );
      assert.equal(afterRow?.operational_status, "ready_for_arrival");
    });
  });
}
