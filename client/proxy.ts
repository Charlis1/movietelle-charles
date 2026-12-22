import {
  neonAuthPublicRoutes,
  requireNeonAuthConfigured,
} from "@/lib/auth/config";
import { getNeonAuth } from "@/lib/auth/server";

requireNeonAuthConfigured();

const auth = getNeonAuth();
if (!auth) {
  throw new Error("Neon Auth client failed to initialize.");
}

export default auth.middleware({
  loginUrl: "/auth/sign-in",
  // The access-token route checks the session itself and answers 401 JSON.
  // Keeping it public stops the proxy redirecting it to the sign-in HTML page,
  // which the admin fetch client cannot parse.
  publicRoutes: [...neonAuthPublicRoutes, "/api/admin/access-token"],
});

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|favicons/|svg/|social/|images/|.*\\.(?:svg|png|jpg|jpeg|webp|ico|webmanifest)$).*)",
  ],
};
