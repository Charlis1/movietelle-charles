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

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

if (!databaseUrl) {
  describe("HTTP guest booking (integration)", () => {
    it("requires DATABASE_URL when CI or MOVIETELLE_REQUIRE_DB_TESTS is set", () => {
      if (requireDatabaseTests) {
        assert.fail(
          "DATABASE_URL must be set for HTTP integration tests in CI.",
        );
      }
    });
  });
} else {
  const { httpJson } = await import("./http-client.js");
  const { createHttpTestServer } = await import("./http-server.js");
  const {
    beginBookingBody,
    bookingStayDates,
    cleanupBookingFixture,
    sampleBookingGuest,
    seedBookingFixture,
  } = await import("./booking-fixture.js");
  const { HTTP_TEST_PREFIX } = await import("./tenancy-fixture.js");
  const { pool } = await import("../db.js");

  type BookingFixture = Awaited<ReturnType<typeof seedBookingFixture>>;

  let baseUrl = "";
  let closeServer: (() => Promise<void>) | undefined;
  let fixture: BookingFixture;

  before(async () => {
    const { prepareDatabase } = await import("../db/prepare.js");
    await prepareDatabase();
    const { default: app } = await import("../app.js");
    const server = await createHttpTestServer(app);
    baseUrl = server.baseUrl;
    closeServer = server.close;
    fixture = await seedBookingFixture();
  });

  after(async () => {
    if (fixture) {
      await cleanupBookingFixture({
        property: fixture.property,
        room: fixture.room,
      });
      await cleanupBookingFixture();
    }
    await closeServer?.();
  });

  describe("HTTP guest booking (integration)", () => {
    it("rejects guest check-in for invalid and expired tokens", async () => {
      const invalid = await httpJson(
        baseUrl,
        "/api/guest/check-in/not-a-token",
      );
      assert.equal(invalid.status, 404);

      const expiredId = `${HTTP_TEST_PREFIX}book_expired_res`;
      const expiredToken = `${expiredId}-portal`;
      await pool.query(
        `INSERT INTO guests (id, payload) VALUES ($1, '{"fullName":"Expired","email":"exp@g.test"}'::jsonb)
         ON CONFLICT (id) DO NOTHING`,
        [`${HTTP_TEST_PREFIX}book_expired_guest`],
      );
      await pool.query(
        `INSERT INTO reservations (
           id, token, guest_id, property_id, room_id, check_in, check_out,
           booking_status, operational_status, payload
         ) VALUES ($1, $2, $3, $4, $5, '2032-01-01', '2032-01-05', 'cancelled', 'expired', '{}'::jsonb)
         ON CONFLICT (id) DO NOTHING`,
        [
          expiredId,
          expiredToken,
          `${HTTP_TEST_PREFIX}book_expired_guest`,
          fixture.property,
          fixture.room,
        ],
      );
      const expired = await httpJson(
        baseUrl,
        `/api/guest/check-in/${expiredToken}`,
      );
      assert.equal(expired.status, 410);
      await pool.query(`DELETE FROM reservations WHERE id = $1`, [expiredId]);
      await pool.query(`DELETE FROM guests WHERE id = $1`, [
        `${HTTP_TEST_PREFIX}book_expired_guest`,
      ]);
    });

    it("scopes public catalog and booking to organization host slug", async () => {
      const catalogA = await httpJson(baseUrl, "/api/public/catalog", {
        organizationSlug: fixture.org.slug,
      });
      assert.equal(catalogA.status, 200);
      const bodyA = asRecord(catalogA.body);
      const roomTypesA = bodyA.roomTypes as unknown[];
      assert.ok(
        roomTypesA.some((row) => asRecord(row).id === fixture.roomType),
      );

      const catalogB = await httpJson(baseUrl, "/api/public/catalog", {
        organizationSlug: fixture.orgB.slug,
      });
      assert.equal(catalogB.status, 200);
      const bodyB = asRecord(catalogB.body);
      const roomTypesB = bodyB.roomTypes as unknown[];
      assert.ok(
        !roomTypesB.some((row) => asRecord(row).id === fixture.roomType),
      );

      const beginMissing = await httpJson(
        baseUrl,
        "/api/public/booking/begin",
        {
          method: "POST",
          organizationSlug: fixture.org.slug,
          body: { checkIn: fixture.checkIn },
        },
      );
      assert.equal(beginMissing.status, 400);
    });

    it("completes a public booking begin and payment flow", async () => {
      const begin = await httpJson(baseUrl, "/api/public/booking/begin", {
        method: "POST",
        organizationSlug: fixture.org.slug,
        body: beginBookingBody(fixture, "success-booker@http-test.local"),
      });
      assert.equal(begin.status, 201);
      const beginBody = asRecord(begin.body);
      const attempt = asRecord(beginBody.attempt);
      const attemptId = String(attempt.id);

      const payment = await httpJson(
        baseUrl,
        `/api/public/booking/attempts/${attemptId}/payment`,
        {
          method: "POST",
          organizationSlug: fixture.org.slug,
          body: { outcome: "success" },
        },
      );
      assert.equal(payment.status, 200);
      const payBody = asRecord(payment.body);
      const reservation = asRecord(payBody.reservation);
      const confirmationToken = String(payBody.confirmationToken);
      assert.ok(confirmationToken.length > 0);

      const confirmation = await httpJson(
        baseUrl,
        `/api/public/booking/confirmation/${confirmationToken}`,
        { organizationSlug: fixture.org.slug },
      );
      assert.equal(confirmation.status, 200);
      assert.equal(
        asRecord(asRecord(confirmation.body).reservation).id,
        reservation.id,
      );

      const portalToken = String(reservation.token);
      const checkIn = await httpJson(
        baseUrl,
        `/api/guest/check-in/${portalToken}`,
      );
      assert.equal(checkIn.status, 200);

      const registrationBody = {
        reservationId: reservation.id,
        token: portalToken,
        primaryGuest: sampleBookingGuest("success-booker@http-test.local"),
      };
      const registration = await httpJson(
        baseUrl,
        `/api/guest/check-in/${portalToken}/registration`,
        {
          method: "POST",
          body: registrationBody,
        },
      );
      assert.equal(registration.status, 201);
      assert.equal(asRecord(registration.body).status, "submitted");

      const resubmit = await httpJson(
        baseUrl,
        `/api/guest/check-in/${portalToken}/registration`,
        {
          method: "POST",
          body: { ...registrationBody, primaryGuest: { fullName: "Changed" } },
        },
      );
      assert.equal(resubmit.status, 409);
    });

    it("returns 404 for unknown booking verification", async () => {
      const verify = await httpJson(baseUrl, "/api/guest/bookings/verify", {
        method: "POST",
        body: { reference: "zzzzzz", email: "nobody@http-test.local" },
      });
      assert.equal(verify.status, 404);
    });

    it("returns 400 when booking verification is missing reference or email", async () => {
      const missing = await httpJson(baseUrl, "/api/guest/bookings/verify", {
        method: "POST",
        body: { reference: "abc" },
      });
      assert.equal(missing.status, 400);
    });

    it("enforces guest portal checkout only after check-in", async () => {
      const resId = `${HTTP_TEST_PREFIX}book_guest_co_res`;
      const guestId = `${HTTP_TEST_PREFIX}book_guest_co_guest`;
      const portalToken = `${resId}-portal`;
      await pool.query(
        `INSERT INTO guests (id, payload) VALUES ($1, $2::jsonb)
         ON CONFLICT (id) DO NOTHING`,
        [
          guestId,
          JSON.stringify({
            fullName: "Checkout Guest",
            email: "guest-co@http-test.local",
          }),
        ],
      );
      await pool.query(
        `INSERT INTO reservations (
           id, token, guest_id, property_id, room_id, check_in, check_out,
           booking_status, operational_status, payload
         ) VALUES ($1, $2, $3, $4, $5, '2032-09-01', '2032-09-05', 'confirmed', 'not_started', $6::jsonb)
         ON CONFLICT (id) DO NOTHING`,
        [
          resId,
          portalToken,
          guestId,
          fixture.property,
          fixture.room,
          JSON.stringify({
            id: resId,
            token: portalToken,
            guestId,
            propertyId: fixture.property,
            roomId: fixture.room,
            checkIn: "2032-09-01",
            checkOut: "2032-09-05",
            operationalStatus: "not_started",
            registrationStatus: "approved",
          }),
        ],
      );

      const tooEarly = await httpJson(
        baseUrl,
        `/api/guest/check-in/${portalToken}/checkout`,
        {
          method: "POST",
          body: { inventoryConfirmed: true },
        },
      );
      assert.equal(tooEarly.status, 409);

      await pool.query(
        `UPDATE reservations
         SET operational_status = 'checked_in',
             payload = jsonb_set(payload, '{operationalStatus}', '"checked_in"', true)
         WHERE id = $1`,
        [resId],
      );

      const completed = await httpJson(
        baseUrl,
        `/api/guest/check-in/${portalToken}/checkout`,
        {
          method: "POST",
          body: { inventoryConfirmed: true, notes: "Leaving now" },
        },
      );
      assert.equal(completed.status, 200);
      assert.equal(
        asRecord(asRecord(completed.body).reservation).operationalStatus,
        "checked_out",
      );

      await pool.query(`DELETE FROM reservations WHERE id = $1`, [resId]);
      await pool.query(`DELETE FROM guests WHERE id = $1`, [guestId]);
    });

    it("allows exactly one concurrent hold for the same room and dates", async () => {
      await cleanupBookingFixture({
        property: fixture.property,
        room: fixture.room,
      });
      fixture = await seedBookingFixture();
      const { checkIn, checkOut } = bookingStayDates();

      const responses = await Promise.all(
        [0, 1, 2].map((index) =>
          httpJson(baseUrl, "/api/public/booking/begin", {
            method: "POST",
            organizationSlug: fixture.org.slug,
            body: beginBookingBody(fixture, `racer-${index}@http-test.local`),
          }),
        ),
      );

      const successes = responses.filter((res) => res.status === 201);
      const conflicts = responses.filter((res) => res.status === 409);
      assert.equal(successes.length, 1);
      assert.equal(conflicts.length, 2);
      for (const conflict of conflicts) {
        const err = asRecord(conflict.body).error;
        const message =
          typeof err === "object" && err
            ? String(asRecord(err).message ?? "")
            : String(err ?? "");
        assert.match(message, /available/i);
      }
      assert.equal(checkIn, fixture.checkIn);
      assert.equal(checkOut, fixture.checkOut);
    });

    it("does not block booking after holds expire", async () => {
      await cleanupBookingFixture({
        property: fixture.property,
        room: fixture.room,
      });
      fixture = await seedBookingFixture();
      const staleHoldId = `${HTTP_TEST_PREFIX}book_stale_hold`;
      const past = new Date(Date.now() - 60_000).toISOString();
      await pool.query(
        `INSERT INTO booking_holds (id, payload) VALUES ($1, $2::jsonb)`,
        [
          staleHoldId,
          JSON.stringify({
            id: staleHoldId,
            roomId: fixture.room,
            checkIn: fixture.checkIn,
            checkOut: fixture.checkOut,
            status: "active",
            expiresAt: past,
          }),
        ],
      );
      await pool.query(
        `INSERT INTO room_stay_locks (
           id, room_id, check_in, check_out, lock_kind, source_id, status, expires_at
         ) VALUES ($1, $2, $3::date, $4::date, 'hold', $5, 'active', $6::timestamptz)`,
        [
          `${staleHoldId}_lock`,
          fixture.room,
          fixture.checkIn,
          fixture.checkOut,
          staleHoldId,
          past,
        ],
      );

      const begin = await httpJson(baseUrl, "/api/public/booking/begin", {
        method: "POST",
        organizationSlug: fixture.org.slug,
        body: beginBookingBody(fixture, "after-expire@http-test.local"),
      });
      assert.equal(begin.status, 201);
    });

    it("rejects public booking for unpublished properties", async () => {
      await pool.query(
        `UPDATE properties
         SET payload = payload - 'listingStatus' - 'listed'
         WHERE id = $1`,
        [fixture.property],
      );
      try {
        const begin = await httpJson(baseUrl, "/api/public/booking/begin", {
          method: "POST",
          organizationSlug: fixture.org.slug,
          body: beginBookingBody(fixture, "draft-booker@http-test.local"),
        });
        assert.equal(begin.status, 409);
      } finally {
        await pool.query(
          `UPDATE properties
           SET payload = payload || '{"listingStatus":"approved","listed":true}'::jsonb
           WHERE id = $1`,
          [fixture.property],
        );
      }
    });

    it("hides unpublished properties from public catalog", async () => {
      await pool.query(
        `UPDATE properties
         SET payload = payload - 'listingStatus' - 'listed'
         WHERE id = $1`,
        [fixture.property],
      );
      try {
        const catalog = await httpJson(baseUrl, "/api/public/catalog", {
          organizationSlug: fixture.org.slug,
        });
        assert.equal(catalog.status, 200);
        const roomTypes = asRecord(catalog.body).roomTypes as unknown[];
        assert.equal(roomTypes.length, 0);
      } finally {
        await pool.query(
          `UPDATE properties
           SET payload = payload || '{"listingStatus":"approved","listed":true}'::jsonb
           WHERE id = $1`,
          [fixture.property],
        );
      }
    });
  });
}
