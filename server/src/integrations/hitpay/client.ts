import { createHmac, timingSafeEqual } from "node:crypto";

export const HITPAY_PAYMENT_METHODS = ["gcash", "qrph"] as const;
export type HitpayPaymentMethod = (typeof HITPAY_PAYMENT_METHODS)[number];

export type HitpayConfig = {
  apiKey: string;
  webhookSalt: string;
  apiBaseUrl: string;
};

export type HitpayPaymentRequest = {
  id: string;
  url: string;
  status: string;
  amount: string;
  currency: string;
  referenceNumber: string | null;
  paymentMethods: string[];
};

export class HitpayApiError extends Error {
  readonly statusCode: number | undefined;

  constructor(message: string, statusCode?: number) {
    super(message);
    this.name = "HitpayApiError";
    this.statusCode = statusCode;
  }
}

const DEFAULT_API_BASE_URL = "https://api.sandbox.hit-pay.com";
const HITPAY_METHOD_SET = new Set<string>(HITPAY_PAYMENT_METHODS);

export function readHitpayConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): HitpayConfig | null {
  const apiKey = env.HITPAY_API_KEY?.trim();
  const webhookSalt = env.HITPAY_WEBHOOK_SALT?.trim();
  if (!apiKey || !webhookSalt) {
    return null;
  }
  const apiBaseUrl = (
    env.HITPAY_API_BASE_URL?.trim() || DEFAULT_API_BASE_URL
  ).replace(/\/+$/, "");
  return { apiKey, webhookSalt, apiBaseUrl };
}

export function isHitpayConfigured(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return readHitpayConfigFromEnv(env) !== null;
}

export function isHitpayPaymentMethod(
  value: unknown,
): value is HitpayPaymentMethod {
  return typeof value === "string" && HITPAY_METHOD_SET.has(value);
}

/**
 * Maps Movietelle payment method labels to HitPay method codes.
 * Only GCash and QR Ph are supported for this HitPay integration.
 */
export function mapPaymentMethodToHitpay(
  method: string,
): HitpayPaymentMethod | null {
  const normalized = method.trim().toLowerCase();
  if (normalized === "gcash") return "gcash";
  if (normalized === "qr ph" || normalized === "qrph") return "qrph";
  return null;
}

/**
 * Verifies the HitPay webhook HMAC-SHA256 signature against the raw request body.
 */
export function verifyHitpayWebhookSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  salt: string,
): boolean {
  if (!signatureHeader || !salt) {
    return false;
  }
  const expected = createHmac("sha256", salt).update(rawBody).digest("hex");
  const expectedBuf = Buffer.from(expected, "utf8");
  const receivedBuf = Buffer.from(signatureHeader.trim().toLowerCase(), "utf8");
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, receivedBuf);
}

type HitpayApiResponse = {
  id?: string;
  url?: string;
  status?: string;
  amount?: string | number;
  currency?: string;
  reference_number?: string | null;
  payment_methods?: string[];
  message?: string;
  error?: string;
};

function toPaymentRequest(data: HitpayApiResponse): HitpayPaymentRequest {
  if (!data.id || !data.url || !data.status) {
    throw new HitpayApiError(
      data.message ||
        data.error ||
        "HitPay response did not include payment request details.",
    );
  }
  return {
    id: data.id,
    url: data.url,
    status: data.status,
    amount: String(data.amount ?? "0"),
    currency: String(data.currency ?? "PHP"),
    referenceNumber:
      typeof data.reference_number === "string" ? data.reference_number : null,
    paymentMethods: Array.isArray(data.payment_methods)
      ? data.payment_methods
      : [],
  };
}

export class HitpayClient {
  private readonly config: HitpayConfig;
  private readonly fetchImpl: typeof fetch;

  constructor(config: HitpayConfig, fetchImpl: typeof fetch = fetch) {
    this.config = config;
    this.fetchImpl = fetchImpl;
  }

  /**
   * Creates a HitPay payment request restricted to GCash and/or QR Ph.
   */
  async createPaymentRequest(input: {
    amount: number;
    currency?: string;
    paymentMethods: HitpayPaymentMethod[];
    referenceNumber: string;
    email?: string;
    name?: string;
    purpose?: string;
    redirectUrl?: string;
    webhookUrl?: string;
  }): Promise<HitpayPaymentRequest> {
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      throw new HitpayApiError("Payment amount must be greater than zero.");
    }
    const methods = input.paymentMethods.filter(isHitpayPaymentMethod);
    if (methods.length === 0) {
      throw new HitpayApiError(
        "HitPay payment request requires at least one supported method (gcash or qrph).",
      );
    }

    const body = new URLSearchParams({
      amount: input.amount.toFixed(2),
      currency: (input.currency ?? "PHP").toUpperCase(),
      reference_number: input.referenceNumber,
    });
    for (const method of methods) {
      body.append("payment_methods[]", method);
    }
    if (input.email) body.set("email", input.email);
    if (input.name) body.set("name", input.name);
    if (input.purpose) body.set("purpose", input.purpose);
    if (input.redirectUrl) body.set("redirect_url", input.redirectUrl);
    if (input.webhookUrl) body.set("webhook", input.webhookUrl);

    const response = await this.fetchImpl(
      `${this.config.apiBaseUrl}/v1/payment-requests`,
      {
        method: "POST",
        headers: {
          "X-BUSINESS-API-KEY": this.config.apiKey,
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body,
      },
    );

    const data = (await response.json()) as HitpayApiResponse;
    if (!response.ok) {
      throw new HitpayApiError(
        data.message ||
          data.error ||
          `HitPay payment request failed with HTTP ${response.status}.`,
        response.status,
      );
    }

    return toPaymentRequest(data);
  }

  /**
   * Fetches the current status of a HitPay payment request.
   */
  async getPaymentRequest(
    paymentRequestId: string,
  ): Promise<HitpayPaymentRequest> {
    const response = await this.fetchImpl(
      `${this.config.apiBaseUrl}/v1/payment-requests/${encodeURIComponent(paymentRequestId)}`,
      {
        method: "GET",
        headers: {
          "X-BUSINESS-API-KEY": this.config.apiKey,
          Accept: "application/json",
        },
      },
    );

    const data = (await response.json()) as HitpayApiResponse;
    if (!response.ok) {
      throw new HitpayApiError(
        data.message ||
          data.error ||
          `HitPay payment lookup failed with HTTP ${response.status}.`,
        response.status,
      );
    }

    return toPaymentRequest(data);
  }
}

let singletonClient: HitpayClient | null = null;
let singletonKey: string | null = null;

export function getHitpayClient(
  env: NodeJS.ProcessEnv = process.env,
): HitpayClient | null {
  const config = readHitpayConfigFromEnv(env);
  if (!config) {
    return null;
  }
  const key = JSON.stringify(config);
  if (!singletonClient || singletonKey !== key) {
    singletonClient = new HitpayClient(config);
    singletonKey = key;
  }
  return singletonClient;
}
