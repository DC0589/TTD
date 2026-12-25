import { NextResponse, type NextRequest } from "next/server";
import { getNeonAuth, isNeonAuthConfigured } from "@/lib/neon/auth";

export function proxy(request: NextRequest) {
  if (!isNeonAuthConfigured()) return NextResponse.next({ request });

  return getNeonAuth().middleware({
    loginUrl: "/",
    publicRoutes: ["/", "/auth/verify-email"],
  })(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
