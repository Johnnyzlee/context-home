import { languageCookie } from "@/lib/i18n/messages";
import { isDemo } from "@/lib/database-config";
import { NextResponse } from "next/server";

import { createSessionCookie, isRoleConfigured } from "@/lib/auth";

const loopbackHostnames = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);

function getLoopbackOrigin(request: Request) {
  const host = request.headers.get("host")?.trim();

  if (!host || !/^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(host)) {
    return undefined;
  }

  try {
    const origin = new URL(`http://${host}`);
    return loopbackHostnames.has(origin.hostname) ? origin : undefined;
  } catch {
    return undefined;
  }
}

function noStore(response: NextResponse) {
  response.headers.set("Cache-Control", "no-store, max-age=0");
  return response;
}

function unavailable() {
  return noStore(new NextResponse(null, { status: 404 }));
}

export async function GET(request: Request) {
  const loopbackOrigin = getLoopbackOrigin(request);

  if (!isDemo() || !loopbackOrigin || !isRoleConfigured("owner")) {
    return unavailable();
  }

  const response = NextResponse.redirect(new URL("/", loopbackOrigin), 303);
  response.cookies.set(createSessionCookie("local-owner"));

  const language = new URL(request.url).searchParams.get("lang");
  if (language === "en" || language === "zh-CN") {
    response.cookies.set(languageCookie, language, { path: "/", maxAge: 31536000, sameSite: "lax" });
  }
  return noStore(response);
}
