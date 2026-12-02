// The headers every response carries (spec, Server security), the same bytes
// the client's preview sends (quest/client/build/plugins.ts PREVIEW_HEADERS),
// so an e2e run meets this policy. A test holds the two equal. Scripts come
// from the app's own files only. Style elements may be inline: the built-in
// terminal (xterm.js) draws through <style> elements it writes (owner,
// 2026-12-02); inline style attributes in markup stay refused.
export const SECURITY_HEADERS: Readonly<Record<string, string>> = Object.freeze(
  {
    "Content-Security-Policy":
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; style-src-elem 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
  },
);

/** Every API response's Cache-Control. */
export const API_CACHE = "no-store";
