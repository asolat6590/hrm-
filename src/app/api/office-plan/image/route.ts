import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, schema } from "@/db";
import {
  contentType,
  MAX_PLAN_BYTES,
  readPlanFile,
  removePlanFile,
  savePlanFile,
  sniffImage,
} from "@/lib/office-plan-file";
import { getCurrent } from "@/lib/session";

/** Any signed-in user may see the plan picture. */
export async function GET() {
  if (!(await getCurrent())) return new NextResponse(null, { status: 401 });
  const plan = await db.query.officePlan.findFirst({
    where: eq(schema.officePlan.id, 1),
  });
  const bytes = plan?.imageFile ? await readPlanFile(plan.imageFile) : null;
  if (!plan?.imageFile || !bytes)
    return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": contentType(plan.imageFile),
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/** Admin uploads a new picture: multipart form with `file`, `width`, `height`. */
export async function POST(request: Request) {
  const current = await getCurrent();
  if (current?.employee.role !== "admin")
    return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const width = Number(form?.get("width"));
  const height = Number(form?.get("height"));
  if (!(file instanceof File))
    return NextResponse.json({ error: "no_file" }, { status: 400 });
  if (file.size > MAX_PLAN_BYTES)
    return NextResponse.json({ error: "too_big" }, { status: 413 });
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 50 ||
    height < 50 ||
    width > 20000 ||
    height > 20000
  ) {
    return NextResponse.json({ error: "bad_image" }, { status: 400 });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const ext = sniffImage(bytes);
  if (!ext) return NextResponse.json({ error: "bad_type" }, { status: 415 });

  const name = await savePlanFile(bytes, ext);
  const old = await db.query.officePlan.findFirst({
    where: eq(schema.officePlan.id, 1),
  });
  await db
    .insert(schema.officePlan)
    .values({ id: 1, imageFile: name, width, height })
    .onConflictDoUpdate({
      target: schema.officePlan.id,
      set: { imageFile: name, width, height, updatedAt: new Date() },
    });
  await removePlanFile(old?.imageFile);

  return NextResponse.json({ ok: true, width, height, version: Date.now() });
}

/** Admin removes the picture → the generated drawing is shown again. */
export async function DELETE() {
  const current = await getCurrent();
  if (current?.employee.role !== "admin")
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const old = await db.query.officePlan.findFirst({
    where: eq(schema.officePlan.id, 1),
  });
  await db
    .update(schema.officePlan)
    .set({ imageFile: null, updatedAt: new Date() })
    .where(eq(schema.officePlan.id, 1));
  await removePlanFile(old?.imageFile);
  return NextResponse.json({ ok: true });
}
