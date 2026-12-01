/**
 * Accept only same-origin, absolute-path redirects. Anything that could be
 * parsed as a scheme, protocol-relative URL or backslash-escaped origin is
 * rejected and replaced with a safe fallback.
 */
export function safeNextPath(
  candidate: string | null | undefined,
  fallback = "/workspaces",
): string {
  if (!candidate) return fallback;

  let decoded = candidate;
  try {
    decoded = decodeURIComponent(candidate);
  } catch {
    return fallback;
  }

  if (
    !candidate.startsWith("/") ||
    decoded.startsWith("//") ||
    decoded.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(decoded)
  ) {
    return fallback;
  }

  try {
    const base = "https://devflow.invalid";
    const url = new URL(candidate, base);
    if (url.origin !== base) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
