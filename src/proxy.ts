import { getSessionCookie } from "better-auth/cookies";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import createIntlMiddleware from "next-intl/middleware";
import { routing } from "@/i18n/routing";

const intl = createIntlMiddleware(routing);

/**
 * 1) Adds the language prefix (/ru, /uz).
 * 2) Fast check: no session cookie → send to the login page.
 *    The real session + role check happens on the server (src/lib/session.ts).
 */
export default function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const [, maybeLocale, ...rest] = pathname.split("/");
  const locale = (routing.locales as readonly string[]).includes(maybeLocale)
    ? maybeLocale
    : null;

  if (locale) {
    const isLogin = rest[0] === "login";
    if (!isLogin && !getSessionCookie(request)) {
      return NextResponse.redirect(new URL(`/${locale}/login`, request.url));
    }
  }
  return intl(request);
}

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
