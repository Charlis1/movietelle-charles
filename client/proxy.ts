import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  neonAuthPublicRoutes,
  requireNeonAuthConfigured,
} from "@/lib/auth/config";
import { getNeonAuth } from "@/lib/auth/server";
import { isHostDeskPathname } from "@/lib/host-desk-path";

requireNeonAuthConfigured();

const auth = getNeonAuth();
if (!auth) {
  throw new Error("Neon Auth client failed to initialize.");
}

// The access-token route checks the session itself and answers 401 JSON.
// Keeping it public stops the proxy redirecting it to the sign-in HTML page,
// which the admin fetch client cannot parse.
const publicMiddleware = auth.middleware({
  loginUrl: "/auth/sign-in",
  publicRoutes: [...neonAuthPublicRoutes, "/api/admin/access-token"],
});

// Host admin desk routes live under /hosts/[slug]/(dashboard|reservations|...)
// and must never bypass proxy auth via the storefront /hosts public prefix.
const hostDeskMiddleware = auth.middleware({
  loginUrl: "/auth/sign-in",
  publicRoutes: [
    ...neonAuthPublicRoutes.filter((route) => route !== "/hosts"),
    "/api/admin/access-token",
  ],
});

export default async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const handler = isHostDeskPathname(pathname)
    ? hostDeskMiddleware
    : publicMiddleware;
  const response = await handler(request);
  const location = response?.headers.get("location");
  if (location) {
    const target = new URL(location, request.url);
    if (
      target.pathname === "/auth/sign-in" &&
      !target.searchParams.has("redirectTo")
    ) {
      const nextUrl = new URL("/auth/sign-in", request.url);
      nextUrl.searchParams.set(
        "redirectTo",
        `${pathname}${request.nextUrl.search}`,
      );
      const nextResponse = NextResponse.redirect(nextUrl);
      for (const cookie of response.headers.getSetCookie()) {
        nextResponse.headers.append("set-cookie", cookie);
      }
      return nextResponse;
    }
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|favicons/|svg/|social/|images/|.*\\.(?:svg|png|jpg|jpeg|webp|ico|webmanifest)$).*)",
  ],
};
