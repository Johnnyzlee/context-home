import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { createSessionCookie, SESSION_COOKIE, verifySessionToken } from "@/lib/auth";

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (path === "/api/login" || path === "/api/dev-login"
    || path.startsWith("/_next/static/") || path === "/_next/image"
    || path === "/favicon.ico" || path === "/robots.txt") {
    return NextResponse.next();
  }

  // Only the dedicated Route Handler accepts bearer credentials. Never
  // substitute a browser session for an Agent key, or renew one here.
  if (path.startsWith("/api/v1/")) return NextResponse.next();

  const session = verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  const role = session?.role;

  if (request.nextUrl.pathname === "/login") {
    return role
      ? NextResponse.redirect(new URL("/", request.url))
      : NextResponse.next();
  }

  if (!role) {
    return NextResponse.redirect(
      new URL("/login", request.url),
      request.method === "GET" || request.method === "HEAD" ? 307 : 303,
    );
  }

  const response = NextResponse.next();
  if (
    session.shouldRenew &&
    request.method === "GET" &&
    !path.startsWith("/api/") &&
    !request.headers.has("next-router-prefetch") &&
    request.headers.get("purpose") !== "prefetch"
  ) {
    response.cookies.set(createSessionCookie(role));
  }
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("X-Private-Role", role);
  return response;
}

export const config = {
  matcher: "/:path*",
};
