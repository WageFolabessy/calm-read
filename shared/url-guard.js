const INTERNAL_SCHEMES = new Set([
  "edge:",
  "chrome:",
  "devtools:",
  "chrome-extension:",
  "extension:",
  "chrome-untrusted:",
  "chrome-search:",
  "isolated-app:"
]);

const SPECIAL_SCHEMES = new Set([
  "about:",
  "data:",
  "blob:",
  "view-source:",
  "javascript:",
  "mailto:",
  "tel:",
  "ws:",
  "wss:",
  "ftp:"
]);

function isProtectedWebStore(hostname, pathname) {
  if (hostname === "microsoftedge.microsoft.com") {
    return true;
  }
  if (hostname === "chromewebstore.google.com") {
    return true;
  }
  if (
    hostname === "chrome.google.com" &&
    (pathname === "/webstore" || pathname.startsWith("/webstore/"))
  ) {
    return true;
  }
  return false;
}

function isSafeHostname(hostname) {
  if (typeof hostname !== "string" || hostname.length === 0 || hostname.length > 253) {
    return false;
  }
  if (hostname === "*" || hostname.includes("*")) {
    return false;
  }
  if (/[\s/?#@\\]/.test(hostname)) {
    return false;
  }
  return true;
}

export function inspectTabUrl(rawUrl) {
  if (typeof rawUrl !== "string" || rawUrl.trim().length === 0) {
    return {
      supported: false,
      reasonCode: "unavailable_url",
      displayHost: "System page",
      statusLabel: "Browser Locked",
      message: "This page does not allow extension access."
    };
  }

  const trimmed = rawUrl.trim();
  const lower = trimmed.toLowerCase();

  if (lower.startsWith("view-source:")) {
    return {
      supported: false,
      reasonCode: "special_scheme",
      displayHost: "view-source",
      statusLabel: "Unsupported",
      message: "Source view does not support color overrides."
    };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch (_) {
    return {
      supported: false,
      reasonCode: "invalid_url",
      displayHost: "Invalid address",
      statusLabel: "Unsupported",
      message: "Unrecognized page URL format."
    };
  }

  const protocol = parsed.protocol.toLowerCase();

  if (INTERNAL_SCHEMES.has(protocol)) {
    const hostPart = parsed.hostname || trimmed.split("/")[2] || protocol.replace(":", "");
    return {
      supported: false,
      reasonCode: "browser_internal",
      displayHost: `${protocol}//${hostPart}`,
      statusLabel: "Browser Locked",
      message: "Microsoft Edge system pages are locked for browser security."
    };
  }

  if (protocol === "file:") {
    return {
      supported: false,
      reasonCode: "local_file",
      displayHost: "Local file (file://)",
      statusLabel: "Unsupported",
      message: "Local files are not modified by this extension."
    };
  }

  if (SPECIAL_SCHEMES.has(protocol) || (protocol !== "http:" && protocol !== "https:")) {
    return {
      supported: false,
      reasonCode: "special_scheme",
      displayHost: `${protocol.replace(":", "")} page`,
      statusLabel: "Unsupported",
      message: "This URL scheme does not support CSS injection."
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname || "/";

  if (!isSafeHostname(hostname)) {
    return {
      supported: false,
      reasonCode: "invalid_host",
      displayHost: "Invalid host",
      statusLabel: "Unsupported",
      message: "The page hostname is not valid for site permissions."
    };
  }

  if (isProtectedWebStore(hostname, pathname)) {
    return {
      supported: false,
      reasonCode: "extension_store",
      displayHost: hostname,
      statusLabel: "Browser Locked",
      message: "Extension store pages are locked by the browser."
    };
  }

  const originKey = `${protocol}//${hostname}`;
  const matchPattern = `${protocol}//${hostname}/*`;
  const displayHost = parsed.port ? `${hostname}:${parsed.port}` : hostname;

  return {
    supported: true,
    reasonCode: "ok",
    protocol,
    hostname,
    displayHost,
    originKey,
    matchPattern,
    statusLabel: "Ready",
    message: ""
  };
}

export function normalizeOriginKey(rawOrigin) {
  if (typeof rawOrigin !== "string" || rawOrigin.trim().length === 0) {
    return null;
  }
  const info = inspectTabUrl(rawOrigin.trim());
  if (!info.supported) {
    return null;
  }
  return info.originKey;
}

export function originToMatchPattern(originKey) {
  const normalized = normalizeOriginKey(originKey);
  if (!normalized) {
    return null;
  }
  return `${normalized}/*`;
}

export function isWildcardOriginPattern(pattern) {
  if (typeof pattern !== "string") {
    return false;
  }
  return (
    pattern === "<all_urls>" ||
    pattern === "*://*/*" ||
    pattern === "http://*/*" ||
    pattern === "https://*/*"
  );
}

export function matchPatternToOriginKey(pattern) {
  if (typeof pattern !== "string" || isWildcardOriginPattern(pattern)) {
    return null;
  }
  const match = /^(https?):\/\/([^/*\s]+)\/\*$/i.exec(pattern.trim());
  if (!match) {
    return null;
  }
  const candidateUrl = `${match[1].toLowerCase()}://${match[2].toLowerCase()}/`;
  return normalizeOriginKey(candidateUrl);
}
