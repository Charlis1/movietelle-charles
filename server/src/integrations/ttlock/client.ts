export type TtlockConfig = {
  clientId: string;
  clientSecret: string;
  username: string;
  passwordMd5: string;
  apiBaseUrl: string;
};

export type TtlockCreatedPasscode = {
  keyboardPwdId: number;
  passcode: string;
  startDateMs: number;
  endDateMs: number;
};

type TtlockTokenResponse = {
  access_token?: string;
  expires_in?: number;
  errcode?: number;
  errmsg?: string;
  description?: string;
};

type TtlockApiResponse = {
  errcode?: number;
  errmsg?: string;
  description?: string;
  keyboardPwdId?: number;
};

export class TtlockApiError extends Error {
  readonly code: number | undefined;

  constructor(message: string, code?: number) {
    super(message);
    this.name = "TtlockApiError";
    this.code = code;
  }
}

const DEFAULT_API_BASE_URL = "https://euapi.ttlock.com";
const TOKEN_EXPIRY_BUFFER_MS = 60_000;
const ADD_TYPE_VIA_GATEWAY = 2;
const DELETE_TYPE_VIA_GATEWAY = 2;

export function readTtlockConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): TtlockConfig | null {
  const clientId = env.TTLOCK_CLIENT_ID?.trim();
  const clientSecret = env.TTLOCK_CLIENT_SECRET?.trim();
  const username = env.TTLOCK_USERNAME?.trim();
  const passwordMd5 = env.TTLOCK_PASSWORD_MD5?.trim();
  if (!clientId || !clientSecret || !username || !passwordMd5) {
    return null;
  }
  const apiBaseUrl = (
    env.TTLOCK_API_BASE_URL?.trim() || DEFAULT_API_BASE_URL
  ).replace(/\/+$/, "");
  return {
    clientId,
    clientSecret,
    username,
    passwordMd5: passwordMd5.toLowerCase(),
    apiBaseUrl,
  };
}

export function isTtlockConfigured(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return readTtlockConfigFromEnv(env) !== null;
}

export class TtlockClient {
  private readonly config: TtlockConfig;
  private readonly fetchImpl: typeof fetch;
  private cachedToken: { accessToken: string; expiresAtMs: number } | null =
    null;

  constructor(config: TtlockConfig, fetchImpl: typeof fetch = fetch) {
    this.config = config;
    this.fetchImpl = fetchImpl;
  }

  private async getAccessToken(nowMs: number = Date.now()): Promise<string> {
    if (
      this.cachedToken &&
      this.cachedToken.expiresAtMs - TOKEN_EXPIRY_BUFFER_MS > nowMs
    ) {
      return this.cachedToken.accessToken;
    }

    const body = new URLSearchParams({
      clientId: this.config.clientId,
      clientSecret: this.config.clientSecret,
      username: this.config.username,
      password: this.config.passwordMd5,
    });

    const response = await this.fetchImpl(
      `${this.config.apiBaseUrl}/oauth2/token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      },
    );

    if (!response.ok) {
      throw new TtlockApiError(
        `TTLock OAuth request failed with HTTP ${response.status}.`,
      );
    }

    const data = (await response.json()) as TtlockTokenResponse;
    if (!data.access_token || typeof data.expires_in !== "number") {
      throw new TtlockApiError(
        data.description ||
          data.errmsg ||
          "TTLock OAuth response did not include an access token.",
        data.errcode,
      );
    }

    this.cachedToken = {
      accessToken: data.access_token,
      expiresAtMs: nowMs + data.expires_in * 1000,
    };
    return this.cachedToken.accessToken;
  }

  /**
   * Adds a custom passcode directly to the smart lock via the TTLock WiFi/Smart Gateway.
   * Uses `addType=2` (via gateway) so the passcode is valid only between `startDateMs`
   * and `endDateMs`.
   */
  async createCustomPasscode(input: {
    lockId: number;
    passcode: string;
    name: string;
    startDateMs: number;
    endDateMs: number;
    nowMs?: number;
  }): Promise<TtlockCreatedPasscode> {
    const nowMs = input.nowMs ?? Date.now();
    const accessToken = await this.getAccessToken(nowMs);

    const body = new URLSearchParams({
      clientId: this.config.clientId,
      accessToken,
      lockId: String(input.lockId),
      keyboardPwd: input.passcode,
      keyboardPwdName: input.name,
      startDate: String(input.startDateMs),
      endDate: String(input.endDateMs),
      addType: String(ADD_TYPE_VIA_GATEWAY),
      date: String(nowMs),
    });

    const response = await this.fetchImpl(
      `${this.config.apiBaseUrl}/v3/keyboardPwd/add`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      },
    );

    if (!response.ok) {
      throw new TtlockApiError(
        `TTLock passcode creation failed with HTTP ${response.status}.`,
      );
    }

    const data = (await response.json()) as TtlockApiResponse;
    if (
      (typeof data.errcode === "number" && data.errcode !== 0) ||
      typeof data.keyboardPwdId !== "number"
    ) {
      throw new TtlockApiError(
        data.description ||
          data.errmsg ||
          "TTLock failed to create custom passcode.",
        data.errcode,
      );
    }

    return {
      keyboardPwdId: data.keyboardPwdId,
      passcode: input.passcode,
      startDateMs: input.startDateMs,
      endDateMs: input.endDateMs,
    };
  }

  /**
   * Deletes an existing passcode from the smart lock via the TTLock WiFi/Smart Gateway.
   * Uses `deleteType=2` (via gateway).
   */
  async deletePasscode(input: {
    lockId: number;
    keyboardPwdId: number;
    nowMs?: number;
  }): Promise<void> {
    const nowMs = input.nowMs ?? Date.now();
    const accessToken = await this.getAccessToken(nowMs);

    const body = new URLSearchParams({
      clientId: this.config.clientId,
      accessToken,
      lockId: String(input.lockId),
      keyboardPwdId: String(input.keyboardPwdId),
      deleteType: String(DELETE_TYPE_VIA_GATEWAY),
      date: String(nowMs),
    });

    const response = await this.fetchImpl(
      `${this.config.apiBaseUrl}/v3/keyboardPwd/delete`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      },
    );

    if (!response.ok) {
      throw new TtlockApiError(
        `TTLock passcode deletion failed with HTTP ${response.status}.`,
      );
    }

    const data = (await response.json()) as TtlockApiResponse;
    if (typeof data.errcode === "number" && data.errcode !== 0) {
      throw new TtlockApiError(
        data.description || data.errmsg || "TTLock failed to delete passcode.",
        data.errcode,
      );
    }
  }
}

let singletonClient: TtlockClient | null = null;
let singletonKey: string | null = null;

export function getTtlockClient(
  env: NodeJS.ProcessEnv = process.env,
): TtlockClient | null {
  const config = readTtlockConfigFromEnv(env);
  if (!config) {
    return null;
  }
  const key = JSON.stringify(config);
  if (!singletonClient || singletonKey !== key) {
    singletonClient = new TtlockClient(config);
    singletonKey = key;
  }
  return singletonClient;
}
