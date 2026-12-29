import { throwApiError } from "@/lib/api-error";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ??
  "http://localhost:3001";

export async function uploadRegistrationIdDocument(
  token: string,
  file: File,
): Promise<{ key: string; documentName: string }> {
  const normalizedToken = token.trim().toLowerCase();
  const response = await fetch(
    `${API_BASE}/api/guest/check-in/${encodeURIComponent(normalizedToken)}/id-upload`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fileName: file.name,
        contentType: file.type || "application/octet-stream",
      }),
    },
  );
  if (!response.ok) {
    await throwApiError(response, "Unable to prepare ID upload.");
  }
  const { uploadUrl, key, documentName } = (await response.json()) as {
    uploadUrl: string;
    key: string;
    documentName: string;
  };

  const put = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": file.type || "application/octet-stream" },
    body: file,
  });
  if (!put.ok) {
    throw new Error("Unable to upload ID document.");
  }

  return { key, documentName };
}
