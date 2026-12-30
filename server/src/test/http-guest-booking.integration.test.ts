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

function sortedStatuses(responses: { status: number }[]): number[] {
  return responses.map((response) => response.status).toSorted();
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
  const { initHttpTestAuth, signTestAdminToken } = await import(
    "./test-jwt.js"
  );
  const { pool } = await import("../db.js");

  type BookingFixture = Awaited<ReturnType<typeof seedBookingFixture>>;

  // Every request here comes from one IP, so lift the per-IP request limit.
  process.env.BOOKING_BEGIN_LIMIT_PER_IP = "1000";

  let baseUrl = "";
  let closeServer: (() => Promise<void>) | undefined;
  let fixture: BookingFixture;

  async function resetFixture(): Promise<void> {
    await cleanupBookingFixture({
      property: fixture.property,
      room: fixture.room,
    });
    fixture = await seedBookingFixture();
  }

  before(async () => {
    await initHttpTestAuth();
    const { prepareDatabase } = await import("../db/prepare.js");
    await prepareDatabase();
    const { default: app } = await import("../app.js");
    const server = await createHttpTestServer(app);
    baseUrl = server.baseUrl;
    closeServer = server.close;
    fixture = await seedBookingFixture();
  });

  after(async () => {
    try {
      if (fixture) {
        await cleanupBookingFixture({
          property: fixture.property,
          room: fixture.room,
        });
        await cleanupBookingFixture({
          property: fixture.propertyB,
          room: fixture.roomB,
        });
        await cleanupBookingFixture();
      }
    } finally {
      await closeServer?.();
    }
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
        `INSERT INTO guests (id, organization_id, payload) VALUES ($1, $2, '{"fullName":"Expired","email":"exp@g.test"}'::jsonb)
         ON CONFLICT (id) DO NOTHING`,
        [`${HTTP_TEST_PREFIX}book_expired_guest`, fixture.org.id],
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

      // Platform-level pages send no slug: the catalog aggregates every
      // host's approved listings, and an unknown slug is a 404.
      const catalogAll = await httpJson(baseUrl, "/api/public/catalog");
      assert.equal(catalogAll.status, 200);
      const bodyAll = asRecord(catalogAll.body);
      const roomTypesAll = bodyAll.roomTypes as unknown[];
      assert.ok(
        roomTypesAll.some((row) => asRecord(row).id === fixture.roomType),
      );
      assert.ok(
        roomTypesAll.some((row) => asRecord(row).id === fixture.roomTypeB),
      );

      const catalogUnknown = await httpJson(baseUrl, "/api/public/catalog", {
        organizationSlug: `${fixture.org.slug}-missing`,
      });
      assert.equal(catalogUnknown.status, 404);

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

      const retry = await httpJson(
        baseUrl,
        `/api/public/booking/attempts/${attemptId}/payment`,
        {
          method: "POST",
          organizationSlug: fixture.org.slug,
          body: { outcome: "success" },
        },
      );
      assert.equal(retry.status, 200);
      const retryBody = asRecord(retry.body);
      assert.equal(
        asRecord(retryBody.reservation).id,
        reservation.id,
        "retry must return the original reservation",
      );
      assert.equal(retryBody.confirmationToken, confirmationToken);

      const reservationCount = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM reservations WHERE room_id = $1`,
        [fixture.room],
      );
      assert.equal(Number(reservationCount.rows[0]?.count ?? 0), 1);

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
        primaryGuest: {
          ...sampleBookingGuest("success-booker@http-test.local"),
          emergencyContact: "+639170000001",
        },
        occupants: [],
        identification: {
          type: "Passport",
          number: "P1234567",
          documentName: "passport.jpg",
          notes: "",
        },
        agreements: {
          houseRules: true,
          propertyPolicies: true,
          terms: true,
          privacy: true,
        },
        status: "approved",
        reviewNote: "Set by the browser",
      };

      // A name sent as a number must be rejected before anything is saved.
      const badName = await httpJson(
        baseUrl,
        `/api/guest/check-in/${portalToken}/registration`,
        {
          method: "POST",
          body: {
            ...registrationBody,
            primaryGuest: { ...registrationBody.primaryGuest, fullName: 12345 },
          },
        },
      );
      assert.equal(badName.status, 400);
      const savedAfterBadName = await pool.query(
        `SELECT 1 FROM registrations WHERE reservation_id = $1`,
        [reservation.id],
      );
      assert.equal(savedAfterBadName.rowCount, 0);

      const registration = await httpJson(
        baseUrl,
        `/api/guest/check-in/${portalToken}/registration`,
        {
          method: "POST",
          body: registrationBody,
        },
      );
      assert.equal(registration.status, 201);
      const saved = asRecord(registration.body);
      assert.equal(saved.status, "submitted");
      assert.equal(saved.reviewNote, null);

      const resubmit = await httpJson(
        baseUrl,
        `/api/guest/check-in/${portalToken}/registration`,
        {
          method: "POST",
          body: {
            ...registrationBody,
            primaryGuest: {
              ...registrationBody.primaryGuest,
              fullName: "Changed Name",
            },
          },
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
        `INSERT INTO guests (id, organization_id, payload) VALUES ($1, $3, $2::jsonb)
         ON CONFLICT (id) DO NOTHING`,
        [
          guestId,
          JSON.stringify({
            fullName: "Checkout Guest",
            email: "guest-co@http-test.local",
          }),
          fixture.org.id,
        ],
      );
      await pool.query(
        `INSERT INTO reservations (
           id, token, guest_id, property_id, room_id, check_in, check_out,
           booking_status, operational_status, payload
         ) VALUES ($1, $2, $3, $4, $5, '2032-09-01T14:00+08', '2032-09-01T18:00+08', 'confirmed', 'not_started', $6::jsonb)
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
            checkIn: "2032-09-01T14:00",
            checkOut: "2032-09-01T18:00",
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

    it("caps active holds per email and per IP", async () => {
      const stays = [
        ["2032-10-01T14:00", "2032-10-01T18:00"],
        ["2032-10-05T14:00", "2032-10-05T18:00"],
        ["2032-10-09T14:00", "2032-10-09T18:00"],
      ] as const;
      const beginAll = (email: (index: number) => string) =>
        Promise.all(
          stays.map(([checkIn, checkOut], index) =>
            httpJson(baseUrl, "/api/public/booking/begin", {
              method: "POST",
              organizationSlug: fixture.org.slug,
              body: {
                ...beginBookingBody(fixture, email(index)),
                checkIn,
                checkOut,
              },
            }),
          ),
        );

      try {
        // Different emails, one IP. Sent together to cover the race.
        await resetFixture();
        const sameIp = await beginAll(
          (index) => `hold-${index}@http-test.local`,
        );
        assert.deepEqual(sortedStatuses(sameIp), [201, 201, 429]);

        // Releasing a hold frees a place.
        const held = sameIp.find((response) => response.status === 201);
        const holdId = String(asRecord(asRecord(held?.body).hold).id);
        const release = await httpJson(
          baseUrl,
          `/api/public/booking/holds/${holdId}/release`,
          { method: "POST", organizationSlug: fixture.org.slug },
        );
        assert.equal(release.status, 200);
        const again = await httpJson(baseUrl, "/api/public/booking/begin", {
          method: "POST",
          organizationSlug: fixture.org.slug,
          body: {
            ...beginBookingBody(fixture, "hold-again@http-test.local"),
            checkIn: "2032-10-13T14:00",
            checkOut: "2032-10-13T18:00",
          },
        });
        assert.equal(again.status, 201);

        // One email, with the IP cap out of the way.
        await resetFixture();
        process.env.BOOKING_MAX_HOLDS_PER_IP = "50";
        const sameEmail = await beginAll((index) =>
          index === 0 ? "Same@http-test.local" : "same@http-test.local",
        );
        assert.deepEqual(sortedStatuses(sameEmail), [201, 201, 429]);
      } finally {
        delete process.env.BOOKING_MAX_HOLDS_PER_IP;
      }
    });

    it("finalizes one attempt exactly once under concurrent payment requests", async () => {
      await cleanupBookingFixture({
        property: fixture.property,
        room: fixture.room,
      });
      fixture = await seedBookingFixture();
      const begin = await httpJson(baseUrl, "/api/public/booking/begin", {
        method: "POST",
        organizationSlug: fixture.org.slug,
        body: beginBookingBody(fixture, "concurrent-pay@http-test.local"),
      });
      assert.equal(begin.status, 201);
      const attemptId = String(asRecord(asRecord(begin.body).attempt).id);

      const responses = await Promise.all(
        [0, 1].map(() =>
          httpJson(
            baseUrl,
            `/api/public/booking/attempts/${attemptId}/payment`,
            {
              method: "POST",
              organizationSlug: fixture.org.slug,
              body: { outcome: "success" },
            },
          ),
        ),
      );
      const statuses = responses.map((response) => response.status);
      assert.ok(
        statuses.every((status) => status === 200 || status === 409),
        `unexpected payment statuses: ${statuses.join(", ")}`,
      );
      assert.ok(statuses.includes(200));
      const reservationIds = new Set(
        responses
          .filter((response) => response.status === 200)
          .map((response) =>
            String(asRecord(asRecord(response.body).reservation).id),
          ),
      );
      assert.equal(reservationIds.size, 1);

      const reservations = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM reservations WHERE room_id = $1`,
        [fixture.room],
      );
      assert.equal(Number(reservations.rows[0]?.count ?? 0), 1);
      const attemptRow = await pool.query<{ payload: Record<string, unknown> }>(
        `SELECT payload FROM booking_attempts WHERE id = $1`,
        [attemptId],
      );
      assert.equal(attemptRow.rows[0]?.payload.status, "CONFIRMED");
    });

    it("recovers a stale PROCESSING attempt after a crash", async () => {
      await cleanupBookingFixture({
        property: fixture.property,
        room: fixture.room,
      });
      fixture = await seedBookingFixture();
      const begin = await httpJson(baseUrl, "/api/public/booking/begin", {
        method: "POST",
        organizationSlug: fixture.org.slug,
        body: beginBookingBody(fixture, "stuck-pay@http-test.local"),
      });
      assert.equal(begin.status, 201);
      const attemptId = String(asRecord(asRecord(begin.body).attempt).id);
      const staleAt = new Date(Date.now() - 10 * 60_000).toISOString();
      await pool.query(
        `UPDATE booking_attempts
         SET payload = payload || jsonb_build_object(
           'paymentState', 'PROCESSING',
           'processingStartedAt', $2::text
         )
         WHERE id = $1`,
        [attemptId, staleAt],
      );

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
      const reservations = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM reservations WHERE room_id = $1`,
        [fixture.room],
      );
      assert.equal(Number(reservations.rows[0]?.count ?? 0), 1);
    });

    it("rejects a fresh PROCESSING attempt instead of paying twice", async () => {
      await cleanupBookingFixture({
        property: fixture.property,
        room: fixture.room,
      });
      fixture = await seedBookingFixture();
      const begin = await httpJson(baseUrl, "/api/public/booking/begin", {
        method: "POST",
        organizationSlug: fixture.org.slug,
        body: beginBookingBody(fixture, "in-flight@http-test.local"),
      });
      assert.equal(begin.status, 201);
      const attemptId = String(asRecord(asRecord(begin.body).attempt).id);
      await pool.query(
        `UPDATE booking_attempts
         SET payload = payload || jsonb_build_object(
           'paymentState', 'PROCESSING',
           'processingStartedAt', $2::text
         )
         WHERE id = $1`,
        [attemptId, new Date().toISOString()],
      );

      const payment = await httpJson(
        baseUrl,
        `/api/public/booking/attempts/${attemptId}/payment`,
        {
          method: "POST",
          organizationSlug: fixture.org.slug,
          body: { outcome: "success" },
        },
      );
      assert.equal(payment.status, 409);
      assert.match(
        String(asRecord(asRecord(payment.body).error).message ?? ""),
        /already being processed/i,
      );
      const reservations = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM reservations WHERE room_id = $1`,
        [fixture.room],
      );
      assert.equal(Number(reservations.rows[0]?.count ?? 0), 0);
    });

    it("keeps same-email guest profiles separate per organization", async () => {
      await cleanupBookingFixture({
        property: fixture.property,
        room: fixture.room,
      });
      fixture = await seedBookingFixture();
      const email = "shared-guest@http-test.local";
      const attempts: { attemptId: string; slug: string }[] = [];
      for (const [slug, roomTypeId] of [
        [fixture.org.slug, fixture.roomType],
        [fixture.orgB.slug, fixture.roomTypeB],
      ] as const) {
        const begin = await httpJson(baseUrl, "/api/public/booking/begin", {
          method: "POST",
          organizationSlug: slug,
          body: {
            ...beginBookingBody(fixture, email),
            roomTypeId,
          },
        });
        assert.equal(begin.status, 201);
        attempts.push({
          attemptId: String(asRecord(asRecord(begin.body).attempt).id),
          slug,
        });
      }
      for (const attempt of attempts) {
        const payment = await httpJson(
          baseUrl,
          `/api/public/booking/attempts/${attempt.attemptId}/payment`,
          {
            method: "POST",
            organizationSlug: attempt.slug,
            body: { outcome: "success" },
          },
        );
        assert.equal(payment.status, 200);
      }

      const guestRows = await pool.query<{
        id: string;
        organization_id: string;
      }>(
        `SELECT id, organization_id FROM guests
         WHERE lower(payload->>'email') = $1`,
        [email],
      );
      assert.equal(guestRows.rowCount, 2);
      assert.deepEqual(
        guestRows.rows.map((row) => row.organization_id).toSorted(),
        [fixture.org.id, fixture.orgB.id].toSorted(),
      );
      assert.notEqual(guestRows.rows[0]?.id, guestRows.rows[1]?.id);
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
         ) VALUES ($1, $2, ($3 || '+08:00')::timestamptz, ($4 || '+08:00')::timestamptz, 'hold', $5, 'active', $6::timestamptz)`,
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

    it("owes the extra nights when staff extend a paid stay", async () => {
      await cleanupBookingFixture({
        property: fixture.property,
        room: fixture.room,
      });
      fixture = await seedBookingFixture();

      const begin = await httpJson(baseUrl, "/api/public/booking/begin", {
        method: "POST",
        organizationSlug: fixture.org.slug,
        body: beginBookingBody(fixture, "extend-paid@http-test.local"),
      });
      assert.equal(begin.status, 201);
      const attemptId = String(asRecord(asRecord(begin.body).attempt).id);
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
      const booked = asRecord(asRecord(payment.body).reservation);
      assert.equal(booked.paymentStatus, "paid");
      assert.equal(Number(booked.balance), 0);
      const paidTotal = Number(booked.totalAmount);

      const adminId = `${HTTP_TEST_PREFIX}book_extend_admin`;
      await pool.query(
        `INSERT INTO organization_members (user_id, organization_id, role)
         VALUES ($1, $2, 'admin')
         ON CONFLICT DO NOTHING`,
        [adminId, fixture.org.id],
      );
      const token = await signTestAdminToken(adminId);

      // Booked 2032-08-10 14:00 to 18:00 (4 hours); extend to 22:00 (8 hours).
      const extend = await httpJson(
        baseUrl,
        `/api/admin/reservations/${String(booked.id)}`,
        {
          method: "PATCH",
          token,
          organizationSlug: fixture.org.slug,
          body: { checkOut: "2032-08-10T22:00" },
        },
      );
      assert.equal(extend.status, 200);
      const extended = asRecord(asRecord(extend.body).reservation);
      const newTotal = Number(extended.totalAmount);
      assert.ok(newTotal > paidTotal, "the longer stay must cost more");
      assert.equal(Number(extended.balance), newTotal - paidTotal);
      assert.equal(extended.paymentStatus, "partial");

      const stored = await pool.query<{ payload: Record<string, unknown> }>(
        `SELECT payload FROM reservations WHERE id = $1`,
        [String(booked.id)],
      );
      assert.equal(stored.rows[0]?.payload.paymentStatus, "partial");
      assert.equal(
        Number(stored.rows[0]?.payload.balance),
        newTotal - paidTotal,
      );
    });
  });
}
