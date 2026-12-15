import { ApiError, handle, success } from "@/lib/api";
import { boundedForm, uploadedFile, normalizeStudioImage } from "@/lib/studio-api";
import { storeReference } from "@/lib/reference-files";

export const runtime = "nodejs";
const limit = 10 * 1024 * 1024;

export async function POST(request: Request) {
  return handle(request, async () => {
    const form = await boundedForm(request, limit + 65536);
    const raw = form.get("ttl") ?? "86400";
    if (typeof raw !== "string" || !/^\d{2,5}$/.test(raw) || +raw < 60 || +raw > 86400)
      throw new ApiError(400, "有效期应为 60 到 86400 秒");
    const { output, width, height } = await normalizeStudioImage(uploadedFile(form, limit));
    if (output.length > limit) throw new ApiError(413, "转换后的图片超过 10 MiB");
    const { key, expiresAt } = await storeReference(output, +raw);
    const url = new URL("/api/studio/references/" + key, process.env.FORGE_APP_URL || "https://forgekit.cn");
    return success({ url: url.href, expiresAt, width, height, bytes: output.length, mime: "image/webp" }, 201);
  }, { agent: true, write: true });
}
