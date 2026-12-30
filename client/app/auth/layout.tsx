import { getNeonAuth } from "@/lib/auth/server";
import { connection } from "next/server";
import { redirect } from "next/navigation";

export const instant = false;

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();

  const auth = getNeonAuth();
  if (auth) {
    const sessionResult = await auth.getSession().catch(() => null);
    if (sessionResult?.data?.user) {
      redirect("/admin/dashboard");
    }
  }

  return <>{children}</>;
}
