import { setTimeout as delay } from "node:timers/promises";

import { NextResponse } from "next/server";

import {
  createSessionCookie,
  isRoleConfigured,
  isSessionRole,
  passwordMatches,
} from "@/lib/auth";

function redirectToLogin(request: Request, error: "config" | "invalid") {
  const response = NextResponse.redirect(
    new URL(`/login?error=${error}`, request.url),
    303,
  );
  response.headers.set("Cache-Control", "no-store, max-age=0");
  return response;
}

export async function POST(request: Request) {
  let formData: FormData;

  try {
    formData = await request.formData();
  } catch {
    await delay(750);
    return redirectToLogin(request, "invalid");
  }

  const role = formData.get("role");
  const password = formData.get("password");

  if (!isSessionRole(role)) {
    await delay(750);
    return redirectToLogin(request, "invalid");
  }

  if (!isRoleConfigured(role)) {
    return redirectToLogin(request, "config");
  }

  if (typeof password !== "string" || !passwordMatches(password, role)) {
    await delay(750);
    return redirectToLogin(request, "invalid");
  }

  const response = NextResponse.redirect(new URL("/", request.url), 303);
  response.cookies.set(createSessionCookie(role));
  response.headers.set("Cache-Control", "no-store, max-age=0");

  return response;
}
