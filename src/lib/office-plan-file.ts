import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/** Uploaded plan pictures live outside public/ (data/ is git-ignored). */
export const UPLOAD_DIR = path.join(process.cwd(), "data", "uploads");
export const MAX_PLAN_BYTES = 8 * 1024 * 1024;

const TYPES = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
} as const;
export type PlanExt = keyof typeof TYPES;

/** Detects the real file type by its first bytes (not by name). SVG is not allowed. */
export function sniffImage(bytes: Uint8Array): PlanExt | null {
  const b = bytes;
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47)
    return "png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (
    b[0] === 0x52 &&
    b[1] === 0x49 &&
    b[2] === 0x46 &&
    b[3] === 0x46 &&
    b[8] === 0x57 &&
    b[9] === 0x45 &&
    b[10] === 0x42 &&
    b[11] === 0x50
  )
    return "webp";
  return null;
}

export function contentType(file: string) {
  const ext = file.split(".").pop() as PlanExt;
  return TYPES[ext] ?? "application/octet-stream";
}

/** Only our own generated names: plan-<uuid>.<ext>. Blocks path tricks. */
const SAFE_NAME = /^plan-[0-9a-f-]{36}\.(png|jpg|webp)$/;

export async function savePlanFile(bytes: Uint8Array, ext: PlanExt) {
  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = `plan-${crypto.randomUUID()}.${ext}`;
  await writeFile(path.join(UPLOAD_DIR, name), bytes);
  return name;
}

export async function readPlanFile(name: string) {
  if (!SAFE_NAME.test(name)) return null;
  try {
    return await readFile(path.join(UPLOAD_DIR, name));
  } catch {
    return null;
  }
}

export async function removePlanFile(name: string | null | undefined) {
  if (!name || !SAFE_NAME.test(name)) return;
  await rm(path.join(UPLOAD_DIR, name), { force: true });
}
