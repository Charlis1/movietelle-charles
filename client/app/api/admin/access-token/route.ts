import { getNeonAuth } from "@/lib/auth/server";
import { connection } from "next/server";

export async function GET() {
  await connection();
  const auth = getNeonAuth();
  if (!auth) {
    return Response.json(
      { error: "Neon Auth is not configured." },
      { status: 503 },
    );
  }

  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  type AuthToken = {
    token: () => Promise<{
      data: { token?: string } | null;
      error: { message?: string } | null;
    }>;
  };
  const { data, error } = await (auth as AuthToken).token();
  const token = (data as { token?: string } | null)?.token;
  if (error || !token) {
    return Response.json(
      { error: error?.message ?? "Unable to issue access token." },
      { status: 401 },
    );
  }

  return Response.json({ token }, { headers: { "Cache-Control": "no-store" } });
}
