import {
  getBootCssFiles,
  RUNTIME_INJECT_FILES
} from "./shared/palettes.js";
import {
  inspectTabUrl,
  normalizeOriginKey,
  originToMatchPattern,
  matchPatternToOriginKey,
  isWildcardOriginPattern
} from "./shared/url-guard.js";
import {
  STORAGE_KEY,
  PENDING_ENABLE_KEY,
  PENDING_TTL_MS,
  normalizeState,
  reconcileSitesWithPermissions
} from "./shared/storage-schema.js";

const DYNAMIC_SCRIPT_ID = "calm-read-dynamic-styles";

let mutationQueue = Promise.resolve();

function enqueueTask(fn) {
  const next = mutationQueue.then(() => fn());
  mutationQueue = next.catch(() => {});
  return next;
}

async function readStoredState() {
  const data = await chrome.storage.local.get([STORAGE_KEY]);
  return normalizeState(data?.[STORAGE_KEY]);
}

async function writeStoredState(state) {
  const normalized = normalizeState(state);
  await chrome.storage.local.set({ [STORAGE_KEY]: normalized });
  return normalized;
}

async function consumeFreshPendingOrigin() {
  try {
    const raw = await chrome.storage.local.get([PENDING_ENABLE_KEY]);
    const entry = raw?.[PENDING_ENABLE_KEY];
    await chrome.storage.local.remove([PENDING_ENABLE_KEY]);
    if (!entry || typeof entry !== "object") {
      return null;
    }
    const age = Date.now() - Number(entry.timestamp || 0);
    if (age < 0 || age > PENDING_TTL_MS) {
      return null;
    }
    return normalizeOriginKey(entry.originKey);
  } catch (_) {
    return null;
  }
}

async function syncRegisteredContentScripts(state) {
  const existing = await chrome.scripting.getRegisteredContentScripts();
  const existingIds = existing.map((item) => item.id);

  if (existingIds.length > 0) {
    await chrome.scripting.unregisterContentScripts({ ids: existingIds });
  }

  if (state.globalPaused || state.enabledSites.length === 0) {
    return;
  }

  const matches = state.enabledSites
    .map((origin) => originToMatchPattern(origin))
    .filter(Boolean);

  if (matches.length === 0) {
    return;
  }

  const css = getBootCssFiles(state);

  await chrome.scripting.registerContentScripts([
    {
      id: DYNAMIC_SCRIPT_ID,
      matches,
      css,
      runAt: "document_start",
      allFrames: true,
      persistAcrossSessions: true
    }
  ]);
}

function pageApplyRuntimeAttributes(config) {
  const root = document.documentElement;
  if (!root) {
    return { hasCss: true };
  }
  const hasCss =
    getComputedStyle(root).getPropertyValue("--calm-read-runtime-ready").trim() === "1";

  root.setAttribute("data-calm-read-runtime", "on");
  root.setAttribute("data-calm-read-mode", config.autoOsScheme ? "auto" : "manual");
  root.setAttribute("data-calm-read-theme", config.activePreset);
  root.setAttribute("data-calm-read-day", config.dayPreset);
  root.setAttribute("data-calm-read-night", config.nightPreset);
  root.setAttribute("data-calm-read-intensity", config.intensity);

  return { hasCss };
}

function pageDisableRuntimeAttributes() {
  const root = document.documentElement;
  if (!root) {
    return;
  }
  root.setAttribute("data-calm-read-runtime", "off");
  root.removeAttribute("data-calm-read-mode");
  root.removeAttribute("data-calm-read-theme");
  root.removeAttribute("data-calm-read-day");
  root.removeAttribute("data-calm-read-night");
  root.removeAttribute("data-calm-read-intensity");
}

async function applyThemeToOpenTab(tabId, state) {
  try {
    const checkResults = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: pageApplyRuntimeAttributes,
      args: [
        {
          autoOsScheme: state.autoOsScheme,
          activePreset: state.activePreset,
          dayPreset: state.dayPreset,
          nightPreset: state.nightPreset,
          intensity: state.intensity
        }
      ]
    });

    const needsCss = Array.isArray(checkResults)
      ? checkResults.some((frameResult) => !frameResult?.result?.hasCss)
      : true;

    if (needsCss) {
      await chrome.scripting.insertCSS({
        target: { tabId, allFrames: true },
        files: [...RUNTIME_INJECT_FILES]
      });
    }
  } catch (_) {
    // Ignore tabs that are closed, sleeping, or contain restricted sub-frames.
  }
}

async function disableThemeOnOpenTab(tabId) {
  try {
    await chrome.scripting
      .removeCSS({
        target: { tabId, allFrames: true },
        files: [...RUNTIME_INJECT_FILES]
      })
      .catch(() => {});

    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: pageDisableRuntimeAttributes
    });
  } catch (_) {
    // Ignore tabs that are no longer accessible.
  }
}

async function syncOpenTabsForOrigins(state, targetOriginSet = null) {
  let tabs = [];
  try {
    tabs = await chrome.tabs.query({});
  } catch (_) {
    return;
  }

  const enabledSet = new Set(state.enabledSites);

  for (const tab of tabs) {
    if (!tab || typeof tab.id !== "number" || tab.id < 0 || tab.discarded) {
      continue;
    }
    const rawUrl = tab.url || tab.pendingUrl || "";
    if (!rawUrl) {
      continue;
    }
    const info = inspectTabUrl(rawUrl);
    if (!info.supported) {
      continue;
    }
    if (targetOriginSet && !targetOriginSet.has(info.originKey)) {
      continue;
    }

    if (!state.globalPaused && enabledSet.has(info.originKey)) {
      await applyThemeToOpenTab(tab.id, state);
    } else {
      await disableThemeOnOpenTab(tab.id);
    }
  }
}

async function reconcileEverything(syncOpenTabs = false) {
  const current = await readStoredState();
  const perms = await chrome.permissions.getAll();
  const grantedOrigins = Array.isArray(perms?.origins) ? perms.origins : [];
  const reconciledSites = reconcileSitesWithPermissions(
    current.enabledSites,
    grantedOrigins
  );

  const nextState = await writeStoredState({
    ...current,
    enabledSites: reconciledSites
  });

  await syncRegisteredContentScripts(nextState);

  if (syncOpenTabs && nextState.enabledSites.length > 0) {
    await syncOpenTabsForOrigins(nextState, new Set(nextState.enabledSites));
  }

  return nextState;
}

chrome.runtime.onInstalled.addListener(() => {
  enqueueTask(() => reconcileEverything(true));
});

chrome.runtime.onStartup.addListener(() => {
  enqueueTask(() => reconcileEverything(false));
});

chrome.permissions.onAdded.addListener((permissions) => {
  enqueueTask(async () => {
    const addedPatterns = Array.isArray(permissions?.origins)
      ? permissions.origins
      : [];
    if (addedPatterns.length === 0) {
      return;
    }

    const pendingOrigin = await consumeFreshPendingOrigin();
    const current = await readStoredState();
    const nextSites = new Set(current.enabledSites);
    const affectedOrigins = new Set();

    for (const pattern of addedPatterns) {
      if (isWildcardOriginPattern(pattern)) {
        if (pendingOrigin) {
          nextSites.add(pendingOrigin);
          affectedOrigins.add(pendingOrigin);
        }
        continue;
      }
      const originKey = matchPatternToOriginKey(pattern);
      if (originKey) {
        nextSites.add(originKey);
        affectedOrigins.add(originKey);
      }
    }

    if (affectedOrigins.size === 0) {
      return;
    }

    const saved = await writeStoredState({
      ...current,
      enabledSites: Array.from(nextSites)
    });

    await syncRegisteredContentScripts(saved);
    await syncOpenTabsForOrigins(saved, affectedOrigins);
  });
});

chrome.permissions.onRemoved.addListener(() => {
  enqueueTask(() => reconcileEverything(false));
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender?.id !== chrome.runtime.id || !message || typeof message.type !== "string") {
    return false;
  }

  enqueueTask(async () => {
    if (message.type === "GET_STATE") {
      const state = await reconcileEverything(false);
      return { ok: true, state };
    }

    if (message.type === "ENABLE_SITE") {
      const originKey = normalizeOriginKey(message.originKey);
      if (!originKey) {
        return { ok: false, error: "Invalid site origin." };
      }
      const pattern = originToMatchPattern(originKey);
      const hasPerm = await chrome.permissions.contains({ origins: [pattern] });
      if (!hasPerm) {
        return { ok: false, error: "Site access permission has not been granted." };
      }

      await chrome.storage.local.remove([PENDING_ENABLE_KEY]).catch(() => {});
      const current = await readStoredState();
      const sites = new Set(current.enabledSites);
      sites.add(originKey);

      const saved = await writeStoredState({
        ...current,
        enabledSites: Array.from(sites)
      });

      await syncRegisteredContentScripts(saved);
      await syncOpenTabsForOrigins(saved, new Set([originKey]));
      return { ok: true, state: saved };
    }

    if (message.type === "REMOVE_SITE") {
      const originKey = normalizeOriginKey(message.originKey);
      if (!originKey) {
        return { ok: false, error: "Invalid site origin." };
      }
      const current = await readStoredState();
      const sites = current.enabledSites.filter((item) => item !== originKey);
      const saved = await writeStoredState({
        ...current,
        enabledSites: sites
      });

      await syncRegisteredContentScripts(saved);
      // Strip injected styles from open tabs before revoking host permission so scripting access still succeeds.
      await syncOpenTabsForOrigins(saved, new Set([originKey]));

      if (message.revokePermission !== false) {
        const pattern = originToMatchPattern(originKey);
        if (pattern) {
          await chrome.permissions.remove({ origins: [pattern] }).catch(() => false);
        }
      }

      return { ok: true, state: saved };
    }

    if (message.type === "UPDATE_SETTINGS") {
      const patch =
        message.patch && typeof message.patch === "object" ? message.patch : {};
      const current = await readStoredState();
      const merged = normalizeState({
        ...current,
        globalPaused:
          typeof patch.globalPaused === "boolean"
            ? patch.globalPaused
            : current.globalPaused,
        autoOsScheme:
          typeof patch.autoOsScheme === "boolean"
            ? patch.autoOsScheme
            : current.autoOsScheme,
        activePreset:
          typeof patch.activePreset === "string"
            ? patch.activePreset
            : current.activePreset,
        dayPreset:
          typeof patch.dayPreset === "string"
            ? patch.dayPreset
            : current.dayPreset,
        nightPreset:
          typeof patch.nightPreset === "string"
            ? patch.nightPreset
            : current.nightPreset,
        intensity:
          typeof patch.intensity === "string"
            ? patch.intensity
            : current.intensity,
        enabledSites: current.enabledSites
      });

      const saved = await writeStoredState(merged);
      await syncRegisteredContentScripts(saved);

      if (saved.enabledSites.length > 0) {
        await syncOpenTabsForOrigins(saved, new Set(saved.enabledSites));
      }
      return { ok: true, state: saved };
    }

    return { ok: false, error: "Unrecognized message type." };
  })
    .then((res) => sendResponse(res))
    .catch((err) =>
      sendResponse({
        ok: false,
        error: err instanceof Error ? err.message : "An internal error occurred."
      })
    );

  return true;
});
