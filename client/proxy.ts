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
  publicRoutes: [...neonAuthPublicRoutes],
});

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|favicons/|svg/|social/|images/|.*\\.(?:svg|png|jpg|jpeg|webp|ico|webmanifest)$).*)",
  ],
};
