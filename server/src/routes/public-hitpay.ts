import { Router } from "express";
import { asyncRoute } from "../async-route.js";
import { errorMessage } from "../http-error.js";
import {
  getHitpayClient,
  HITPAY_PAYMENT_METHODS,
  HitpayApiError,
  isHitpayPaymentMethod,
  readHitpayConfigFromEnv,
  verifyHitpayWebhookSignature,
  type HitpayPaymentMethod,
} from "../integrations/hitpay/index.js";

export const publicHitpayRouter = Router();

publicHitpayRouter.post(
  "/payment-requests",
  asyncRoute(async (req, res) => {
    const client = getHitpayClient();
    if (!client) {
      return res
        .status(503)
        .json(errorMessage("HitPay payments are not configured."));
    }

    const amount = Number(req.body?.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res
        .status(400)
        .json(errorMessage("Payment amount must be greater than zero."));
    }

    const referenceNumber =
      typeof req.body?.referenceNumber === "string"
        ? req.body.referenceNumber.trim()
        : "";
    if (!referenceNumber) {
      return res
        .status(400)
        .json(errorMessage("Payment referenceNumber is required."));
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
          errorMessage("Only 'gcash' and 'qrph' payment methods are supported."),
        );
    }

    try {
      const paymentRequest = await client.createPaymentRequest({
        amount,
        currency:
          typeof req.body?.currency === "string" ? req.body.currency : "PHP",
        paymentMethods,
        referenceNumber,
        email:
          typeof req.body?.email === "string" ? req.body.email.trim() : undefined,
        name:
          typeof req.body?.name === "string" ? req.body.name.trim() : undefined,
        purpose:
          typeof req.body?.purpose === "string"
            ? req.body.purpose.trim()
            : undefined,
        redirectUrl:
          typeof req.body?.redirectUrl === "string"
            ? req.body.redirectUrl.trim()
            : undefined,
        webhookUrl:
          typeof req.body?.webhookUrl === "string"
            ? req.body.webhookUrl.trim()
            : undefined,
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
    if (!id) {
      return res
        .status(400)
        .json(errorMessage("Payment request ID is required."));
    }
    try {
      const paymentRequest = await client.getPaymentRequest(id);
      return res.json({ paymentRequest });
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
    const rawBody =
      typeof req.body === "string" ? req.body : JSON.stringify(req.body ?? {});
    if (!verifyHitpayWebhookSignature(rawBody, signature, config.webhookSalt)) {
      return res.status(401).json(errorMessage("Invalid HitPay signature."));
    }

    const status =
      typeof req.body?.status === "string" ? req.body.status : "unknown";
    const referenceNumber =
      typeof req.body?.reference_number === "string"
        ? req.body.reference_number
        : null;
    return res.json({ received: true, status, referenceNumber });
  }),
);
