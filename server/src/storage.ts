import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";

const BUCKET = "uploads";
const PRESIGN_SECONDS = 15 * 60;
export const MAX_REGISTRATION_UPLOAD_BYTES = 10 * 1024 * 1024;

const s3 = new S3Client({ forcePathStyle: true });

const ALLOWED_UPLOAD_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);

export function registrationDocumentKey(
  token: string,
  fileName: string,
): string {
  const safeName = fileName
    .replace(/[^\w.-]+/g, "_")
    .replace(/\.{2,}/g, "_")
    .slice(0, 120);
  return `registrations/${token}/${randomUUID()}-${safeName || "document"}`;
}

export function isRegistrationDocumentKey(key: string): boolean {
  return (
    key.startsWith("registrations/") && !key.includes("..") && key.length <= 512
  );
}

/** A key is only valid for the reservation token it was issued under. */
export function isRegistrationDocumentKeyForToken(
  key: string,
  token: string,
): boolean {
  return (
    Boolean(token) &&
    isRegistrationDocumentKey(key) &&
    key.startsWith(`registrations/${token}/`)
  );
}

export async function createRegistrationDownloadUrl(
  key: string,
  token: string,
): Promise<string> {
  if (!isRegistrationDocumentKeyForToken(key, token)) {
    throw new Error("Invalid registration document key.");
  }
  const command = new GetObjectCommand({
    Bucket: BUCKET,
    Key: key,
    ResponseContentDisposition: "attachment",
  });
  return getSignedUrl(s3, command, { expiresIn: PRESIGN_SECONDS });
}

export async function createRegistrationUploadUrl(input: {
  key: string;
  contentType: string;
  contentLength?: number;
}): Promise<string> {
  if (!ALLOWED_UPLOAD_TYPES.has(input.contentType)) {
    throw new Error("Unsupported content type for ID upload.");
  }
  if (!isRegistrationDocumentKey(input.key)) {
    throw new Error("Invalid registration document key.");
  }
  if (input.contentLength !== undefined) {
    if (
      !Number.isSafeInteger(input.contentLength) ||
      input.contentLength <= 0 ||
      input.contentLength > MAX_REGISTRATION_UPLOAD_BYTES
    ) {
      throw new Error("Upload file size exceeds the allowed limit.");
    }
  }
  const command = new PutObjectCommand({
    Bucket: BUCKET,
    Key: input.key,
    ContentType: input.contentType,
    ...(input.contentLength !== undefined
      ? { ContentLength: input.contentLength }
      : {}),
  });
  return getSignedUrl(s3, command, { expiresIn: PRESIGN_SECONDS });
}

export async function smokeObjectStorage(): Promise<{
  key: string;
  body: string;
}> {
  const key = `smoke/${Date.now()}.txt`;
  const body = "movietelle-neon-smoke";
  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: body,
      ContentType: "text/plain",
    }),
  );
  const got = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
  const downloaded = (await got.Body?.transformToString()) ?? "";
  await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
  return { key, body: downloaded };
}
