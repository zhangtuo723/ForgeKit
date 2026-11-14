import type { PageResult } from "./studio-types";

async function request(url: string, options: RequestInit = {}) {
  const response = await fetch(url, { ...options, headers: { "Content-Type": "application/json", ...options.headers }, cache: "no-store" });
  const body = await response.json().catch(() => ({ error: "服务响应异常，请稍后重试" }));
  if (response.status === 401) {
    if (url.startsWith("/api/workbench/")) {
      if (!/\/auth\/(login|register|password)(?:$|\?)/.test(url)) {
        const next = window.location.pathname.startsWith("/workbench") ? window.location.pathname + window.location.search : "/workbench";
        window.location.href = `/workbench/login?next=${encodeURIComponent(next)}`;
      }
    } else if (!url.includes("/auth/login")) { window.location.href = "/studio/login"; }
  }
  if (!response.ok) throw new Error(body.error || "操作失败，请稍后重试");
  return body;
}
export async function api<T>(url: string, options: RequestInit = {}): Promise<T> { return (await request(url, options)).data as T; }
export async function apiPage<T>(url: string, options: RequestInit = {}): Promise<PageResult<T>> { return request(url, options); }

export function formatDate(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value.slice(5).replace("-", "/");
  return new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit" }).format(new Date(value));
}

export function relativeTime(value: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 1) return "刚刚";
  if (minutes < 60) return `${minutes} 分钟前`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} 小时前`;
  return `${Math.floor(minutes / 1440)} 天前`;
}
