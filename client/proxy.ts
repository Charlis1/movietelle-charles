import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { neonAuthPublicRoutes } from "@/lib/auth/config";
import { getNeonAuth } from "@/lib/auth/server";

const auth = getNeonAuth();

export default auth
  ? auth.middleware({
      loginUrl: "/auth/sign-in",
      publicRoutes: [...neonAuthPublicRoutes],
    })
  : (_request: NextRequest) => NextResponse.next();

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|favicons/|svg/|social/|images/|.*\\.(?:svg|png|jpg|jpeg|webp|ico|webmanifest)$).*)",
  ],
};
