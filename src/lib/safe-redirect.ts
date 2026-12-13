/** Only allow same-site relative paths as post-login destinations (no open redirects). */
export function safeCallbackUrl(value: unknown, fallback = "/portals"): string {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  return value;
}
