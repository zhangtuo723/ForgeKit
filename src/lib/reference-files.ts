import { createHash, randomBytes } from "node:crypto";
import { mkdir, readdir, unlink, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { ApiError } from "./api";

// One private directory shared by successive releases on the same host.
// The filename binds the expiry to a digest of the complete bearer link.
const directory = join(homedir(), ".forgekit", "references");
export function referencePath(key: string) {
  const match = /^(\d{13})-[a-f0-9]{64}\.webp$/.exec(key);
  if (!match || Number(match[1]) <= Date.now()) return null;
  const digest = createHash("sha256").update(key).digest("hex");
  return join(directory, match[1] + "-" + digest + ".webp");
}

export async function storeReference(bytes: Buffer, ttl: number) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const now = Date.now();
  let count = 0;
  for (const name of await readdir(directory)) {
    const match = /^(\d{13})-[a-f0-9]{64}\.webp$/.exec(name);
    if (!match) continue;
    if (Number(match[1]) <= now) {
      await unlink(join(directory, name)).catch((err) => {
        if (err.code !== "ENOENT") throw err;
      });
    } else count++;
  }
  if (count >= 256) throw new ApiError(429, "临时参考图已达上限，请稍后再试");
  const expires = Date.now() + ttl * 1000;
  const key = expires + "-" + randomBytes(32).toString("hex") + ".webp";
  const path = referencePath(key)!;
  await writeFile(path, bytes, { flag: "wx", mode: 0o600 });
  setTimeout(() => { void unlink(path).catch(() => {}); }, ttl * 1000).unref();
  return { key, expiresAt: new Date(expires).toISOString() };
}
