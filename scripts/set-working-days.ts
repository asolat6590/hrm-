/**
 * Sets which weekdays are working days (lateness is only counted on them).
 * Until there is a settings page:
 *
 *   pnpm settings:workdays 1,2,3,4,5      Monday–Friday (default)
 *   pnpm settings:workdays 1,2,3,4,5,6    Monday–Saturday
 */
import { db, schema } from "@/db";

const value = (process.argv[2] ?? "").replace(/\s/g, "");
if (!/^[1-7](,[1-7])*$/.test(value)) {
  console.error(
    "Usage: pnpm settings:workdays 1,2,3,4,5   (1 = Monday … 7 = Sunday)",
  );
  process.exit(1);
}

async function main() {
  await db
    .insert(schema.settings)
    .values({ id: 1, workingDays: value })
    .onConflictDoUpdate({
      target: schema.settings.id,
      set: { workingDays: value },
    });
  console.log(`Working days: ${value}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
