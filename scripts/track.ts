/**
 * Who is followed by phone (from "Я пришёл" to "Закончить работу").
 * Other data is not touched.
 *
 *   pnpm track              adds the fictional employee "bobur" and follows him
 *   pnpm track aziz         follow an existing employee
 *   pnpm track aziz off     stop following
 */
import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { TRACKED_EMPLOYEE } from "@/db/tracked-employee";
import { createAccount } from "@/lib/accounts";

async function main() {
  const username = (process.argv[2] ?? TRACKED_EMPLOYEE.username).toLowerCase();
  const on = process.argv[3] !== "off";

  const [found] = await db
    .select({
      id: schema.employees.id,
      fullName: schema.employees.fullName,
      role: schema.employees.role,
    })
    .from(schema.employees)
    .innerJoin(schema.user, eq(schema.user.id, schema.employees.userId))
    .where(eq(schema.user.username, username));

  if (found) {
    if (found.role !== "employee")
      throw new Error("Следить можно только за сотрудником, не за админом.");
    await db
      .update(schema.employees)
      .set({ phoneTracking: on })
      .where(eq(schema.employees.id, found.id));
    // The current point was made under the other rules.
    await db
      .delete(schema.employeePositions)
      .where(eq(schema.employeePositions.employeeId, found.id));
    console.log(
      `${found.fullName} (${username}): слежение по телефону ${on ? "включено" : "выключено"}.`,
    );
    return;
  }
  if (username !== TRACKED_EMPLOYEE.username || !on)
    throw new Error(`Сотрудника с логином «${username}» нет.`);

  const password = process.env.SEED_EMPLOYEE_PASSWORD ?? "";
  if (!password)
    throw new Error("Впишите SEED_EMPLOYEE_PASSWORD в .env.local.");
  const { fullName, position, role, workplace, phoneTracking } =
    TRACKED_EMPLOYEE;
  const user = await createAccount({ username, name: fullName, password });
  const [employee] = await db
    .insert(schema.employees)
    .values({ userId: user.id, fullName, position, role, phoneTracking })
    .returning();
  await db
    .update(schema.workplaces)
    .set({ employeeId: employee.id })
    .where(
      and(
        eq(schema.workplaces.code, workplace),
        isNull(schema.workplaces.employeeId),
      ),
    );
  console.log(
    `Добавлен сотрудник ${fullName}, логин ${username}, пароль — SEED_EMPLOYEE_PASSWORD из .env.local.`,
  );
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
