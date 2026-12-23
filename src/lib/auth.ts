import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins";
import { db, schema } from "@/db";

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "sqlite",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
    },
  }),
  emailAndPassword: {
    enabled: true,
    // Accounts are created only by the admin (src/lib/accounts.ts), never by self sign-up.
    disableSignUp: true,
    minPasswordLength: 8,
  },
  // The site can be opened to the internet (`pnpm tunnel`): slow down password
  // guessing in development too.
  rateLimit: { enabled: true },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  // nextCookies must stay last: it sets cookies from Server Actions.
  plugins: [username(), nextCookies()],
});
