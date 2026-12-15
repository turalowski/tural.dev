import { promises as fs } from "fs";
import path from "path";
import { isUnlocked } from "@/app/lib/unlock";
import { normalizeTargets } from "@/app/lib/targets";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Stores /targets progress in data/targets.json (gitignored).
//
// Only on when the site runs on your own machine: `next dev`, or `next start`
// with TARGETS_FILE=1. On a host like Vercel the file system doesn't keep
// writes, and the /unlock cookie is no real password, so the route stays off
// there and the page falls back to browser storage.
const FILE = path.join(process.cwd(), "data", "targets.json");

function enabled() {
  return process.env.NODE_ENV === "development" || process.env.TARGETS_FILE === "1";
}

function notFound() {
  return new Response("Not found", { status: 404 });
}

export async function GET() {
  if (!enabled() || !isUnlocked()) return notFound();
  try {
    const raw = await fs.readFile(FILE, "utf8");
    return Response.json({ state: normalizeTargets(JSON.parse(raw)) });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return Response.json({ state: null });
    }
    return new Response("Could not read data/targets.json", { status: 500 });
  }
}

export async function PUT(request: Request) {
  if (!enabled() || !isUnlocked()) return notFound();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  const state = normalizeTargets(body);
  // Write to a temp file and rename, so a crash mid-write never leaves a
  // half-written file behind.
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(state, null, 2) + "\n");
  await fs.rename(tmp, FILE);
  return Response.json({ ok: true });
}
