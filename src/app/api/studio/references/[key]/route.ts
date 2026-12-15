import { readFile } from "node:fs/promises";
import { referencePath } from "@/lib/reference-files";

export const runtime = "nodejs";
const headers = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "no-referrer",
};

export async function GET(_request: Request, context: { params: Promise<{ key: string }> }) {
  const { key } = await context.params;
  const path = referencePath(key);
  if (path) {
    try {
      const data = await readFile(path);
      return new Response(new Uint8Array(data), { headers: {
        ...headers, "Content-Type": "image/webp", "Content-Length": String(data.length)
      } });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  return new Response(null, { status: 404, headers });
}
