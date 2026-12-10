// storage.js — everything is kept in this browser's localStorage.
import { PROVIDERS, resolveBaseUrl } from './providers.js';

const SETTINGS_KEY = 'isekaiForge.settings.v1';
const FAVORITES_KEY = 'isekaiForge.favorites.v1';

const DEFAULTS = {
  provider: 'openai',
  temperature: 1.0,
  maxTokens: 8192,
  perProvider: {}, // { [providerId]: { apiKey, model, port, host, baseUrl } }
};

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { return false; }
}

export function loadSettings() {
  const s = { ...DEFAULTS, ...read(SETTINGS_KEY, {}) };
  s.perProvider = { ...(s.perProvider || {}) };
  if (!PROVIDERS[s.provider]) s.provider = DEFAULTS.provider;
  // v1 shipped with 4096, which is too small for several ideas from a thinking model.
  if (!s.tokensMigrated) { if (Number(s.maxTokens) === 4096) s.maxTokens = 8192; s.tokensMigrated = true; }
  return s;
}
export function saveSettings(s) { return write(SETTINGS_KEY, s); }
export function clearSettings() { localStorage.removeItem(SETTINGS_KEY); }

// Flatten saved settings into what the provider adapters need.
export function activeConfig(s, overrides = {}) {
  const id = s.provider;
  const cfg = s.perProvider[id] || {};
  return {
    provider: id,
    apiKey: (cfg.apiKey || '').trim(),
    model: (cfg.model || PROVIDERS[id].defaultModel || '').trim(),
    baseUrl: resolveBaseUrl(id, cfg),
    temperature: Number(s.temperature),
    maxTokens: Number(s.maxTokens) || 8192,
    ...overrides,
  };
}

export function loadFavorites() { return read(FAVORITES_KEY, []); }
export function saveFavorites(list) { return write(FAVORITES_KEY, list); }
