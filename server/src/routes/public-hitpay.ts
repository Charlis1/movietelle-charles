import { Router, type Request } from "express";
import { asyncRoute } from "../async-route.js";
import {
  getPublicBookingAttempt,
  organizationIdForAttempt,
  processPublicBookingPayment,
} from "../booking/checkout-service.js";
import { errorMessage } from "../http-error.js";
import { asRecord } from "../lib/unknown.js";
import {
  getHitpayClient,
  HITPAY_PAYMENT_METHODS,
  HitpayApiError,
  isHitpayPaymentMethod,
  readHitpayConfigFromEnv,
  verifyHitpayWebhookSignature,
  type HitpayPaymentMethod,
} from "../integrations/hitpay/index.js";

type RequestWithRawBody = Request & { rawBody?: string };

export const publicHitpayRouter = Router();

function serverRedirectUrl(attemptId: string): string | undefined {
  const base = (process.env.PUBLIC_APP_URL ?? process.env.CORS_ORIGIN ?? "")
    .trim()
    .replace(/\/+$/, "");
  if (!base) {
    return undefined;
  }
  return `${base}/book/confirmation?attemptId=${encodeURIComponent(attemptId)}`;
}

function serverWebhookUrl(): string | undefined {
  const base = (process.env.PUBLIC_API_URL ?? "").trim().replace(/\/+$/, "");
  if (!base) {
    return undefined;
  }
  return `${base}/api/public/payments/hitpay/webhook`;
}

publicHitpayRouter.post(
  "/payment-requests",
  asyncRoute(async (req, res) => {
    const client = getHitpayClient();
    if (!client) {
      return res
        .status(503)
        .json(errorMessage("HitPay payments are not configured."));
    }

    const attemptId =
      typeof req.body?.attemptId === "string"
        ? req.body.attemptId.trim()
        : typeof req.body?.bookingAttemptId === "string"
          ? req.body.bookingAttemptId.trim()
          : "";
    if (!attemptId) {
      return res
        .status(400)
        .json(errorMessage("A valid booking attemptId is required."));
    }

    const organizationId = await organizationIdForAttempt(attemptId);
    if (!organizationId) {
      return res
        .status(404)
        .json(errorMessage("Booking payment session was not found."));
    }

    const attempt = await getPublicBookingAttempt(attemptId, organizationId);
    if (!attempt) {
      return res
        .status(404)
        .json(errorMessage("Booking payment session was not found."));
    }

    if (attempt.status !== "PENDING_PAYMENT") {
      return res
        .status(409)
        .json(
          errorMessage("This booking session is no longer awaiting payment."),
        );
    }

    const pricing = asRecord(attempt.pricing);
    const amount = Number(pricing.amountDueNow ?? pricing.total ?? 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res
        .status(409)
        .json(errorMessage("Booking payment amount is invalid."));
    }

    const rawMethods = Array.isArray(req.body?.paymentMethods)
      ? req.body.paymentMethods
      : [...HITPAY_PAYMENT_METHODS];
    const paymentMethods: HitpayPaymentMethod[] = rawMethods.filter(
      isHitpayPaymentMethod,
    );
    if (paymentMethods.length === 0) {
      return res
        .status(400)
        .json(
          errorMessage(
            "Only 'gcash' and 'qrph' payment methods are supported.",
          ),
        );
    }

    const guest = asRecord(attempt.guest);
    const email =
      typeof guest.email === "string" && guest.email.trim()
        ? guest.email.trim()
        : undefined;
    const name =
      typeof guest.fullName === "string" && guest.fullName.trim()
        ? guest.fullName.trim()
        : undefined;

    try {
      const paymentRequest = await client.createPaymentRequest({
        amount,
        currency: "PHP",
        paymentMethods,
        referenceNumber: attemptId,
        email,
        name,
        purpose: `Movietelle booking ${attemptId}`,
        redirectUrl: serverRedirectUrl(attemptId),
        webhookUrl: serverWebhookUrl(),
      });
      return res.status(201).json({ paymentRequest });
    } catch (error) {
      console.error("hitpay payment request creation failed", error);
      const message =
        error instanceof HitpayApiError
          ? error.message
          : "Unable to create HitPay payment request right now.";
      return res.status(502).json(errorMessage(message));
    }
  }),
);

publicHitpayRouter.get(
  "/payment-requests/:id",
  asyncRoute(async (req, res) => {
    const client = getHitpayClient();
    if (!client) {
      return res
        .status(503)
        .json(errorMessage("HitPay payments are not configured."));
    }
    const id = String(req.params.id ?? "").trim();
    const attemptId =
      typeof req.query.attemptId === "string" ? req.query.attemptId.trim() : "";
    if (!id || !attemptId) {
      return res
        .status(400)
        .json(errorMessage("Payment request ID and attemptId are required."));
    }

    const organizationId = await organizationIdForAttempt(attemptId);
    if (!organizationId) {
      return res
        .status(404)
        .json(errorMessage("Booking payment session was not found."));
    }

    try {
      const paymentRequest = await client.getPaymentRequest(id);
      if (paymentRequest.referenceNumber !== attemptId) {
        return res
          .status(404)
          .json(errorMessage("Payment request not found for this booking."));
      }
      return res.json({
        paymentRequest: {
          id: paymentRequest.id,
          status: paymentRequest.status,
          amount: paymentRequest.amount,
          currency: paymentRequest.currency,
          referenceNumber: paymentRequest.referenceNumber,
        },
      });
    } catch (error) {
      console.error("hitpay payment lookup failed", error);
      const message =
        error instanceof HitpayApiError
          ? error.message
          : "Unable to fetch HitPay payment request right now.";
      return res.status(502).json(errorMessage(message));
    }
  }),
);

publicHitpayRouter.post(
  "/webhook",
  asyncRoute(async (req, res) => {
    const config = readHitpayConfigFromEnv();
    if (!config) {
      return res
        .status(503)
        .json(errorMessage("HitPay webhook is not configured."));
    }
    const signature = req.header("hitpay-signature");
    const rawBody = (req as RequestWithRawBody).rawBody;
    if (
      typeof rawBody !== "string" ||
      !verifyHitpayWebhookSignature(rawBody, signature, config.webhookSalt)
    ) {
      return res.status(401).json(errorMessage("Invalid HitPay signature."));
    }

    const status =
      typeof req.body?.status === "string" ? req.body.status : "unknown";
    const referenceNumber =
      typeof req.body?.reference_number === "string"
        ? req.body.reference_number.trim()
        : null;

    if (referenceNumber && status.toLowerCase() === "completed") {
      const organizationId = await organizationIdForAttempt(referenceNumber);
      if (organizationId) {
        const attempt = await getPublicBookingAttempt(
          referenceNumber,
          organizationId,
        );
        if (attempt && attempt.status === "PENDING_PAYMENT") {
          const pricing = asRecord(attempt.pricing);
          const expectedAmount = Number(
            pricing.amountDueNow ?? pricing.total ?? 0,
          );
          const rawAmount = req.body?.amount;
          const webhookAmount =
            rawAmount !== undefined && rawAmount !== null && rawAmount !== ""
              ? Number(rawAmount)
              : null;
          const rawCurrency =
            typeof req.body?.currency === "string"
              ? req.body.currency.trim().toUpperCase()
              : null;

          const currencyValid = !rawCurrency || rawCurrency === "PHP";
          const amountValid =
            webhookAmount === null ||
            (Number.isFinite(webhookAmount) &&
              webhookAmount >= expectedAmount - 0.01);

          if (!currencyValid || !amountValid) {
            return res
              .status(400)
              .json(
                errorMessage("HitPay webhook amount or currency mismatch."),
              );
          }

          await processPublicBookingPayment(
            referenceNumber,
            "success",
            organizationId,
          );
        }
      }
    }

    return res.json({ received: true, status, referenceNumber });
  }),
);
