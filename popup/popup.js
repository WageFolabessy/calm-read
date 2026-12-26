import {
  PRESET_ORDER,
  DAY_PRESET_IDS,
  NIGHT_PRESET_IDS,
  PALETTES
} from "../shared/palettes.js";
import { inspectTabUrl } from "../shared/url-guard.js";
import {
  STORAGE_KEY,
  PENDING_ENABLE_KEY,
  normalizeState
} from "../shared/storage-schema.js";

const els = {
  statusBadge: document.getElementById("site-status-badge"),
  hostname: document.getElementById("active-hostname"),
  hostNote: document.getElementById("host-note"),
  siteToggleBtn: document.getElementById("site-toggle-btn"),
  globalPauseToggle: document.getElementById("global-pause-toggle"),
  paletteModeHint: document.getElementById("palette-mode-hint"),
  presetGrid: document.getElementById("preset-grid"),
  autoOsToggle: document.getElementById("auto-os-toggle"),
  autoPairBox: document.getElementById("auto-pair-box"),
  daySelect: document.getElementById("day-preset-select"),
  nightSelect: document.getElementById("night-preset-select"),
  softBtn: document.getElementById("intensity-soft-btn"),
  strictBtn: document.getElementById("intensity-strict-btn"),
  sitesCount: document.getElementById("sites-count"),
  sitesList: document.getElementById("enabled-sites-list"),
  emptySitesNote: document.getElementById("empty-sites-note")
};

let currentTabInfo = inspectTabUrl("");
let currentState = normalizeState(null);
let isBusy = false;

function populateSelectOptions(selectEl, presetIds) {
  const nodes = presetIds.map((id) => {
    const opt = document.createElement("option");
    opt.value = id;
    opt.textContent = PALETTES[id].name;
    return opt;
  });
  selectEl.replaceChildren(...nodes);
}

function buildPresetCards() {
  const cards = PRESET_ORDER.map((id) => {
    const palette = PALETTES[id];
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "preset-card";
    btn.dataset.presetId = id;
    btn.setAttribute("role", "radio");
    btn.setAttribute("aria-checked", "false");

    const top = document.createElement("div");
    top.className = "preset-top";

    const period = document.createElement("span");
    period.className = "preset-period";
    period.textContent = palette.period;

    const contrast = document.createElement("span");
    contrast.className = "preset-contrast";
    contrast.textContent = palette.contrastLabel;

    top.append(period, contrast);

    const strip = document.createElement("div");
    strip.className = "swatch-strip";
    strip.setAttribute("aria-hidden", "true");

    const swatchColors = [
      palette.tokens.bgBase,
      palette.tokens.bgSurface,
      palette.tokens.textPrimary,
      palette.tokens.accent
    ];

    for (const hex of swatchColors) {
      const cell = document.createElement("span");
      cell.className = "swatch-cell";
      cell.style.backgroundColor = hex;
      strip.appendChild(cell);
    }

    const name = document.createElement("span");
    name.className = "preset-name";
    name.textContent = palette.name;

    btn.append(top, strip, name);
    btn.addEventListener("click", () => handlePresetCardClick(id));
    return btn;
  });

  els.presetGrid.replaceChildren(...cards);
}

function showHostMessage(text) {
  if (text) {
    els.hostNote.textContent = text;
    els.hostNote.hidden = false;
  } else {
    els.hostNote.textContent = "";
    els.hostNote.hidden = true;
  }
}

function renderHeader() {
  els.hostname.textContent = currentTabInfo.displayHost;

  if (!currentTabInfo.supported) {
    els.statusBadge.textContent = currentTabInfo.statusLabel;
    els.statusBadge.dataset.tone = "locked";
    els.siteToggleBtn.disabled = true;
    els.siteToggleBtn.dataset.active = "false";
    els.siteToggleBtn.textContent = "Unavailable on this page";
    showHostMessage(currentTabInfo.message);
    return;
  }

  const isSiteEnabled = currentState.enabledSites.includes(currentTabInfo.originKey);

  if (currentState.globalPaused && isSiteEnabled) {
    els.statusBadge.textContent = "Paused";
    els.statusBadge.dataset.tone = "paused";
    showHostMessage("Global pause is active. This site remains saved.");
  } else if (isSiteEnabled) {
    els.statusBadge.textContent = "Active";
    els.statusBadge.dataset.tone = "active";
    showHostMessage("");
  } else {
    els.statusBadge.textContent = "Inactive";
    els.statusBadge.dataset.tone = "neutral";
    showHostMessage(
      currentState.globalPaused ? "Global pause is active." : ""
    );
  }

  els.siteToggleBtn.disabled = isBusy;
  els.siteToggleBtn.dataset.active = isSiteEnabled ? "true" : "false";
  els.siteToggleBtn.textContent = isSiteEnabled
    ? "Disable on this site"
    : "Enable on this site";
}

function renderControls() {
  els.globalPauseToggle.checked = currentState.globalPaused;
  els.autoOsToggle.checked = currentState.autoOsScheme;
  els.autoPairBox.hidden = !currentState.autoOsScheme;
  els.daySelect.value = currentState.dayPreset;
  els.nightSelect.value = currentState.nightPreset;

  els.paletteModeHint.textContent = currentState.autoOsScheme
    ? "Following system"
    : "Manual selection";

  const cards = els.presetGrid.querySelectorAll(".preset-card");
  for (const card of cards) {
    const pid = card.dataset.presetId;
    const isSelected = currentState.autoOsScheme
      ? pid === currentState.dayPreset || pid === currentState.nightPreset
      : pid === currentState.activePreset;
    card.setAttribute("aria-checked", isSelected ? "true" : "false");
  }

  const isStrict = currentState.intensity === "strict";
  els.softBtn.setAttribute("aria-checked", !isStrict ? "true" : "false");
  els.strictBtn.setAttribute("aria-checked", isStrict ? "true" : "false");
}

function formatOriginLabel(originKey) {
  if (originKey.startsWith("https://")) {
    return originKey.slice("https://".length);
  }
  return originKey;
}

function renderSitesList() {
  const sites = currentState.enabledSites;
  els.sitesCount.textContent = `${sites.length} ${sites.length === 1 ? "site" : "sites"}`;

  if (sites.length === 0) {
    els.sitesList.replaceChildren();
    els.sitesList.hidden = true;
    els.emptySitesNote.hidden = false;
    return;
  }

  els.sitesList.hidden = false;
  els.emptySitesNote.hidden = true;

  const items = sites.map((originKey) => {
    const li = document.createElement("li");
    li.className = "site-item";

    const label = document.createElement("span");
    label.className = "site-origin";
    label.textContent = formatOriginLabel(originKey);
    label.title = originKey;

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "remove-site-btn";
    removeBtn.textContent = "Remove";
    removeBtn.disabled = isBusy;
    removeBtn.setAttribute(
      "aria-label",
      `Remove and revoke permission for ${formatOriginLabel(originKey)}`
    );
    removeBtn.addEventListener("click", () => handleRemoveSite(originKey));

    li.append(label, removeBtn);
    return li;
  });

  els.sitesList.replaceChildren(...items);
}

function renderAll() {
  renderHeader();
  renderControls();
  renderSitesList();
}

async function sendAction(payload) {
  try {
    const response = await chrome.runtime.sendMessage(payload);
    if (response?.ok && response.state) {
      currentState = normalizeState(response.state);
      renderAll();
    } else if (response?.error) {
      showHostMessage(response.error);
    }
  } catch (_) {
    const raw = await chrome.storage.local.get([STORAGE_KEY]);
    currentState = normalizeState(raw?.[STORAGE_KEY]);
    renderAll();
  }
}

async function handleSiteToggleClick() {
  if (!currentTabInfo.supported || isBusy) {
    return;
  }

  const originKey = currentTabInfo.originKey;
  const matchPattern = currentTabInfo.matchPattern;
  const currentlyEnabled = currentState.enabledSites.includes(originKey);

  if (currentlyEnabled) {
    isBusy = true;
    renderAll();
    await sendAction({
      type: "REMOVE_SITE",
      originKey,
      revokePermission: true
    });
    isBusy = false;
    renderAll();
    return;
  }

  // Persist intent without awaiting so the user gesture for permissions.request stays intact.
  chrome.storage.local.set({
    [PENDING_ENABLE_KEY]: {
      originKey,
      timestamp: Date.now()
    }
  });

  let granted = false;
  try {
    granted = await chrome.permissions.request({ origins: [matchPattern] });
  } catch (_) {
    granted = false;
  }

  if (!granted) {
    await chrome.storage.local.remove([PENDING_ENABLE_KEY]).catch(() => {});
    showHostMessage("Site access permission was not granted.");
    return;
  }

  isBusy = true;
  renderAll();
  await sendAction({
    type: "ENABLE_SITE",
    originKey
  });
  isBusy = false;
  renderAll();
}

async function handleRemoveSite(originKey) {
  if (isBusy) {
    return;
  }
  isBusy = true;
  renderAll();
  await sendAction({
    type: "REMOVE_SITE",
    originKey,
    revokePermission: true
  });
  isBusy = false;
  renderAll();
}

async function handlePresetCardClick(presetId) {
  const palette = PALETTES[presetId];
  if (!palette) {
    return;
  }
  if (currentState.autoOsScheme) {
    const patch =
      palette.scheme === "light"
        ? { dayPreset: presetId }
        : { nightPreset: presetId };
    await sendAction({ type: "UPDATE_SETTINGS", patch });
  } else {
    await sendAction({
      type: "UPDATE_SETTINGS",
      patch: { activePreset: presetId }
    });
  }
}

async function initPopup() {
  populateSelectOptions(els.daySelect, DAY_PRESET_IDS);
  populateSelectOptions(els.nightSelect, NIGHT_PRESET_IDS);
  buildPresetCards();

  els.siteToggleBtn.addEventListener("click", handleSiteToggleClick);

  els.globalPauseToggle.addEventListener("change", () => {
    sendAction({
      type: "UPDATE_SETTINGS",
      patch: { globalPaused: els.globalPauseToggle.checked }
    });
  });

  els.autoOsToggle.addEventListener("change", () => {
    sendAction({
      type: "UPDATE_SETTINGS",
      patch: { autoOsScheme: els.autoOsToggle.checked }
    });
  });

  els.daySelect.addEventListener("change", () => {
    sendAction({
      type: "UPDATE_SETTINGS",
      patch: { dayPreset: els.daySelect.value }
    });
  });

  els.nightSelect.addEventListener("change", () => {
    sendAction({
      type: "UPDATE_SETTINGS",
      patch: { nightPreset: els.nightSelect.value }
    });
  });

  els.softBtn.addEventListener("click", () => {
    if (currentState.intensity !== "soft") {
      sendAction({ type: "UPDATE_SETTINGS", patch: { intensity: "soft" } });
    }
  });

  els.strictBtn.addEventListener("click", () => {
    if (currentState.intensity !== "strict") {
      sendAction({ type: "UPDATE_SETTINGS", patch: { intensity: "strict" } });
    }
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "local" && changes[STORAGE_KEY]) {
      currentState = normalizeState(changes[STORAGE_KEY].newValue);
      renderAll();
    }
  });

  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const activeTab = tabs?.[0];
    currentTabInfo = inspectTabUrl(activeTab?.url || activeTab?.pendingUrl || "");
  } catch (_) {
    currentTabInfo = inspectTabUrl("");
  }

  await sendAction({ type: "GET_STATE" });
  renderAll();
}

initPopup();
