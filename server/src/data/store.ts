import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ReconciledBaselineProfile } from "../models/types.js";

/**
 * Minimal persistent store for the MVP: one JSON file per user under
 * server/.data/. Swappable later for a real database — every call site
 * goes through this module's async interface, not the filesystem directly,
 * so the storage engine can change without touching callers.
 */

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "..", "..", ".data");

async function ensureDataDir(): Promise<void> {
  await mkdir(DATA_DIR, { recursive: true });
}

function profilePath(userId: string): string {
  return join(DATA_DIR, `${userId}.json`);
}

export async function loadProfile(userId: string): Promise<ReconciledBaselineProfile | null> {
  await ensureDataDir();
  try {
    const raw = await readFile(profilePath(userId), "utf-8");
    return JSON.parse(raw) as ReconciledBaselineProfile;
  } catch (err: any) {
    if (err.code === "ENOENT") return null;
    throw err;
  }
}

export async function saveProfile(profile: ReconciledBaselineProfile): Promise<void> {
  await ensureDataDir();
  profile.updatedAt = new Date().toISOString();
  await writeFile(profilePath(profile.userId), JSON.stringify(profile, null, 2), "utf-8");
}

export async function listUserIds(): Promise<string[]> {
  await ensureDataDir();
  const { readdir } = await import("node:fs/promises");
  const files = await readdir(DATA_DIR);
  return files.filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, ""));
}
