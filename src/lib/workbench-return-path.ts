/** Login destinations are confined to this module, never an external URL. */
export function workbenchReturnPath(value: unknown): string {
  if (typeof value !== "string" || /[\s\\]/.test(value) || /%2f|%5c|%0[ad]/i.test(value)) return "/workbench";
  try {
    const url = new URL(value, "https://forgekit.invalid");
    if (url.origin !== "https://forgekit.invalid" || (url.pathname !== "/workbench" && !url.pathname.startsWith("/workbench/"))) return "/workbench";
    if (/^\/workbench\/(?:login|register)(?:\/|$)/.test(url.pathname)) return "/workbench";
    return url.pathname + url.search + url.hash;
  } catch { return "/workbench"; }
}
