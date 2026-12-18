import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  SESSION_COOKIE,
  type SessionRole,
  verifySessionToken,
} from "@/lib/auth";

export async function getSessionRole() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;

  return verifySessionToken(token)?.role ?? null;
}

export async function requireSession(requiredRole?: SessionRole) {
  const role = await getSessionRole();

  if (!role || (requiredRole && role !== requiredRole)) redirect("/login");

  return role;
}
