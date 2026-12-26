import {
  resolvePresetId,
  isValidPresetId,
  isValidDayPresetId,
  isValidNightPresetId
} from "./palettes.js";
import {
  normalizeOriginKey,
  originToMatchPattern
} from "./url-guard.js";

export const STORAGE_KEY = "teduhState";
export const PENDING_ENABLE_KEY = "teduhPendingEnable";
export const PENDING_TTL_MS = 60000;
const MAX_SITES_LIMIT = 500;

export const DEFAULT_STATE = Object.freeze({
  version: 1,
  globalPaused: false,
  autoOsScheme: false,
  activePreset: "warm-paper",
  dayPreset: "warm-paper",
  nightPreset: "dim-moss",
  intensity: "soft",
  enabledSites: Object.freeze([])
});

export function normalizeState(raw) {
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};

  const globalPaused = src.globalPaused === true;
  const autoOsScheme = src.autoOsScheme === true;
  const resolvedActive = resolvePresetId(src.activePreset);
  const resolvedDay = resolvePresetId(src.dayPreset);
  const resolvedNight = resolvePresetId(src.nightPreset);

  const activePreset = isValidPresetId(resolvedActive)
    ? resolvedActive
    : DEFAULT_STATE.activePreset;
  const dayPreset = isValidDayPresetId(resolvedDay)
    ? resolvedDay
    : DEFAULT_STATE.dayPreset;
  const nightPreset = isValidNightPresetId(resolvedNight)
    ? resolvedNight
    : DEFAULT_STATE.nightPreset;
  const intensity = src.intensity === "strict" ? "strict" : "soft";

  const siteSet = new Set();
  if (Array.isArray(src.enabledSites)) {
    for (const item of src.enabledSites) {
      if (siteSet.size >= MAX_SITES_LIMIT) {
        break;
      }
      const clean = normalizeOriginKey(item);
      if (clean) {
        siteSet.add(clean);
      }
    }
  }

  const enabledSites = Array.from(siteSet).sort((a, b) => a.localeCompare(b));

  return {
    version: 1,
    globalPaused,
    autoOsScheme,
    activePreset,
    dayPreset,
    nightPreset,
    intensity,
    enabledSites
  };
}

export function isOriginCoveredByPermissions(originKey, grantedOrigins) {
  const clean = normalizeOriginKey(originKey);
  if (!clean || !Array.isArray(grantedOrigins)) {
    return false;
  }
  const exactPattern = originToMatchPattern(clean);
  const isHttps = clean.startsWith("https://");
  const isHttp = clean.startsWith("http://");

  for (const granted of grantedOrigins) {
    if (typeof granted !== "string") {
      continue;
    }
    if (granted === exactPattern || granted === "<all_urls>" || granted === "*://*/*") {
      return true;
    }
    if (isHttps && granted === "https://*/*") {
      return true;
    }
    if (isHttp && granted === "http://*/*") {
      return true;
    }
    if (granted.startsWith("*://")) {
      const hostTail = clean.replace(/^https?:\/\//, "");
      if (granted === `*://${hostTail}/*`) {
        return true;
      }
    }
  }
  return false;
}

export function reconcileSitesWithPermissions(enabledSites, grantedOrigins) {
  if (!Array.isArray(enabledSites) || !Array.isArray(grantedOrigins)) {
    return [];
  }
  const validSet = new Set();
  for (const site of enabledSites) {
    const clean = normalizeOriginKey(site);
    if (clean && isOriginCoveredByPermissions(clean, grantedOrigins)) {
      validSet.add(clean);
    }
  }
  return Array.from(validSet).sort((a, b) => a.localeCompare(b));
}
