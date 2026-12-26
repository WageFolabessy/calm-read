export const PRESET_ORDER = Object.freeze([
  "warm-paper",
  "cool-mist",
  "dim-moss",
  "night-slate"
]);

export const DAY_PRESET_IDS = Object.freeze([
  "warm-paper",
  "cool-mist"
]);

export const NIGHT_PRESET_IDS = Object.freeze([
  "dim-moss",
  "night-slate"
]);

export const LEGACY_PRESET_ID_MAP = Object.freeze({
  "kertas-hangat": "warm-paper",
  "kabut-sejuk": "cool-mist",
  "lumut-redup": "dim-moss",
  "sabak-malam": "night-slate"
});

export const INTENSITY_MODES = Object.freeze(["soft", "strict"]);

export const RUNTIME_INJECT_FILES = Object.freeze([
  "themes/engine-base.css",
  "themes/runtime.css",
  "themes/custom-sites.css"
]);

export const PALETTES = Object.freeze({
  "warm-paper": Object.freeze({
    id: "warm-paper",
    name: "Warm Paper",
    subtitle: "Warm book cream for bright rooms",
    period: "Day",
    scheme: "light",
    contrastLabel: "12.8:1",
    tokens: Object.freeze({
      bgBase: "#F3ECE0",
      bgSurface: "#EAE1D2",
      bgElevated: "#DFD4C2",
      textPrimary: "#2B2620",
      textSecondary: "#574D41",
      border: "#7B6F60",
      accent: "#1F5E5B",
      accentHover: "#174B48",
      accentText: "#F6F1E7",
      selectionBg: "#CFE2DF",
      selectionText: "#1F1B16"
    })
  }),
  "cool-mist": Object.freeze({
    id: "cool-mist",
    name: "Cool Mist",
    subtitle: "Crisp blue-gray for matte displays",
    period: "Day",
    scheme: "light",
    contrastLabel: "12.4:1",
    tokens: Object.freeze({
      bgBase: "#EAEEF3",
      bgSurface: "#E0E6ED",
      bgElevated: "#D4DCE6",
      textPrimary: "#222A36",
      textSecondary: "#465264",
      border: "#69778C",
      accent: "#1E568A",
      accentHover: "#16436E",
      accentText: "#F2F5F9",
      selectionBg: "#C9DCF0",
      selectionText: "#18202B"
    })
  }),
  "dim-moss": Object.freeze({
    id: "dim-moss",
    name: "Dim Moss",
    subtitle: "Warm moss charcoal to soften IPS glow",
    period: "Night",
    scheme: "dark",
    contrastLabel: "10.9:1",
    tokens: Object.freeze({
      bgBase: "#1F2623",
      bgSurface: "#27302C",
      bgElevated: "#303B36",
      textPrimary: "#DDD8CA",
      textSecondary: "#AFA99A",
      border: "#7A877F",
      accent: "#7FB595",
      accentHover: "#94C7A9",
      accentText: "#17201C",
      selectionBg: "#355043",
      selectionText: "#EAE5D7"
    })
  }),
  "night-slate": Object.freeze({
    id: "night-slate",
    name: "Night Slate",
    subtitle: "Calm blue-gray for night reading",
    period: "Night",
    scheme: "dark",
    contrastLabel: "11.8:1",
    tokens: Object.freeze({
      bgBase: "#1D222D",
      bgSurface: "#252B38",
      bgElevated: "#2E3646",
      textPrimary: "#D8DEE9",
      textSecondary: "#A5B0C2",
      border: "#768399",
      accent: "#82B1E3",
      accentHover: "#9AC2EE",
      accentText: "#161B24",
      selectionBg: "#314866",
      selectionText: "#E6ECF5"
    })
  })
});

export function resolvePresetId(id) {
  if (typeof id !== "string") {
    return null;
  }
  if (PRESET_ORDER.includes(id)) {
    return id;
  }
  return Object.prototype.hasOwnProperty.call(LEGACY_PRESET_ID_MAP, id)
    ? LEGACY_PRESET_ID_MAP[id]
    : null;
}

export function isValidPresetId(id) {
  return typeof id === "string" && PRESET_ORDER.includes(id);
}

export function isValidDayPresetId(id) {
  return typeof id === "string" && DAY_PRESET_IDS.includes(id);
}

export function isValidNightPresetId(id) {
  return typeof id === "string" && NIGHT_PRESET_IDS.includes(id);
}

export function getBootCssFiles(state) {
  const resolvedDay = resolvePresetId(state?.dayPreset);
  const resolvedNight = resolvePresetId(state?.nightPreset);
  const resolvedActive = resolvePresetId(state?.activePreset);

  const dayId = isValidDayPresetId(resolvedDay) ? resolvedDay : "warm-paper";
  const nightId = isValidNightPresetId(resolvedNight) ? resolvedNight : "dim-moss";
  const activeId = isValidPresetId(resolvedActive) ? resolvedActive : "warm-paper";

  const tokenFile = state?.autoOsScheme
    ? `themes/boot/tokens-auto-${dayId}--${nightId}.css`
    : `themes/boot/tokens-${activeId}.css`;

  if (state?.intensity === "strict") {
    return [
      tokenFile,
      "themes/engine-base.css",
      "themes/boot/boot-strict.css",
      "themes/runtime.css",
      "themes/custom-sites.css"
    ];
  }

  return [
    tokenFile,
    "themes/engine-base.css",
    "themes/runtime.css",
    "themes/custom-sites.css"
  ];
}
