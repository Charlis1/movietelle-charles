import { exportSPKI, generateKeyPair, SignJWT } from "jose";

let privateKey: CryptoKey | null = null;

export async function initHttpTestAuth(): Promise<void> {
  const { publicKey, privateKey: priv } = await generateKeyPair("RS256", {
    extractable: true,
  });
  privateKey = priv;
  process.env.MOVIETELLE_HTTP_TEST_AUTH = "1";
  process.env.MOVIETELLE_TEST_JWT_PUBLIC_SPKI = await exportSPKI(publicKey);
}

export async function signTestAdminToken(
  userId: string,
  email = `${userId}@http-test.local`,
  emailVerified = true,
): Promise<string> {
  if (!privateKey) {
    throw new Error("Call initHttpTestAuth() before signTestAdminToken().");
  }
  const { env } = await import("../env.js");
  const authOrigin = new URL(env.auth!.baseUrl).origin;
  return new SignJWT({ email, emailVerified })
    .setProtectedHeader({ alg: "RS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setIssuer(authOrigin)
    .setAudience(authOrigin)
    .setExpirationTime("2h")
    .sign(privateKey);
}
