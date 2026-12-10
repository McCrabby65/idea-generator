// providers.js — one adapter per API "kind", plus a catalog of providers.
// Every call runs straight from the browser to the provider; nothing passes
// through a server of ours.

export const PROVIDERS = {
  openai: {
    label: 'OpenAI', kind: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4.1-mini',
    keyUrl: 'https://platform.openai.com/api-keys',
  },
  anthropic: {
    label: 'Anthropic Claude', kind: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-sonnet-5-5',
    keyUrl: 'https://console.anthropic.com/settings/keys',
  },
  xai: {
    label: 'xAI Grok', kind: 'openai',
    baseUrl: 'https://api.x.ai/v1',
    defaultModel: 'grok-3-mini',
    keyUrl: 'https://console.x.ai',
  },
  gemini: {
    label: 'Google Gemini', kind: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-2.5-flash',
    keyUrl: 'https://aistudio.google.com/app/apikey',
  },
  mistral: {
    label: 'Mistral', kind: 'openai',
    baseUrl: 'https://api.mistral.ai/v1',
    defaultModel: 'mistral-small-latest',
    keyUrl: 'https://console.mistral.ai/api-keys',
  },
  deepseek: {
    label: 'DeepSeek', kind: 'openai',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    keyUrl: 'https://platform.deepseek.com/api_keys',
  },
  groq: {
    label: 'Groq', kind: 'openai',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    keyUrl: 'https://console.groq.com/keys',
  },
  openrouter: {
    label: 'OpenRouter (many models)', kind: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openrouter/auto',
    keyUrl: 'https://openrouter.ai/keys',
  },
  ollama: {
    label: 'Ollama (local)', kind: 'openai', local: true, keyOptional: true,
    host: 'http://localhost', port: 11434, path: '/v1',
    defaultModel: 'llama3.1',
  },
  lmstudio: {
    label: 'LM Studio (local)', kind: 'openai', local: true, keyOptional: true,
    host: 'http://localhost', port: 1234, path: '/v1',
    defaultModel: 'local-model',
  },
  custom: {
    label: 'Custom (OpenAI-compatible)', kind: 'openai', custom: true, keyOptional: true,
    baseUrl: '', defaultModel: '',
  },
};

// Resolve the base URL for a provider from its saved per-provider config.
export function resolveBaseUrl(id, cfg = {}) {
  const p = PROVIDERS[id];
  if (p.local) {
    const host = (cfg.host || p.host).replace(/\/+$/, '');
    const port = cfg.port || p.port;
    return `${host}:${port}${p.path}`;
  }
  if (p.custom) return (cfg.baseUrl || '').replace(/\/+$/, '');
  return p.baseUrl;
}

// ---------------------------------------------------------------- helpers

class ProviderError extends Error {
  constructor(message, status, body) { super(message); this.status = status; this.body = body; }
}

async function request(url, options, providerId) {
  let res;
  try {
    res = await fetch(url, options);
  } catch (err) {
    throw new ProviderError(networkHint(providerId, url), 0, String(err));
  }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!res.ok) {
    const msg = data?.error?.message || data?.error?.type || data?.message || text || res.statusText;
    throw new ProviderError(`${PROVIDERS[providerId].label} returned ${res.status}: ${msg}`, res.status, text);
  }
  return data;
}

function networkHint(id, url) {
  const p = PROVIDERS[id];
  if (p.local) {
    return `Couldn't reach ${url}. Check that ${p.label} is running on that port and allows ` +
      `requests from this page's origin (${location.origin}). For Ollama, start it with ` +
      `OLLAMA_ORIGINS="${location.origin}" — see the README. Some browsers (Safari) also block ` +
      `an https page from calling http://localhost.`;
  }
  return `Couldn't reach ${p.label} (${url}). This is usually a network problem, an ad/privacy ` +
    `blocker, or the provider refusing browser (CORS) requests.`;
}

// Details about the most recent reply (was it cut off by the token limit?).
export const lastReply = { truncated: false, finish: '' };
function noteFinish(reason, truncatedValues) {
  lastReply.finish = reason || '';
  lastReply.truncated = truncatedValues.includes(reason);
}

const isOpenAIReasoning = (model) => /^(o\d|gpt-5)/i.test(model);

// ---------------------------------------------------------------- chat

/**
 * Send one system + user prompt, get text back.
 * @param {object} s { provider, apiKey, model, temperature, maxTokens, baseUrl, json }
 */
export async function chat(s, system, user) {
  const p = PROVIDERS[s.provider];
  if (!p) throw new Error(`Unknown provider: ${s.provider}`);
  if (!s.model) throw new Error('No model set. Open Settings and choose a model.');
  if (!s.apiKey && !p.keyOptional) throw new Error(`No API key saved for ${p.label}. Open Settings to add one.`);
  if (!s.baseUrl) throw new Error('No base URL set. Open Settings and fill in the server address.');

  if (p.kind === 'anthropic') return chatAnthropic(s, system, user);
  if (p.kind === 'gemini') return chatGemini(s, system, user);
  return chatOpenAI(s, system, user);
}

async function chatOpenAI(s, system, user) {
  const official = s.provider === 'openai';
  const body = {
    model: s.model,
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
  };
  if (official) {
    body.max_completion_tokens = s.maxTokens;
    if (!isOpenAIReasoning(s.model)) body.temperature = s.temperature;
  } else {
    body.max_tokens = s.maxTokens;
    body.temperature = s.temperature;
  }

  // JSON mode: hosted OpenAI-style APIs support it; local servers vary, so skip there.
  if (s.json && !PROVIDERS[s.provider].local) body.response_format = { type: 'json_object' };

  const headers = { 'Content-Type': 'application/json' };
  if (s.apiKey) headers.Authorization = `Bearer ${s.apiKey}`;
  if (s.provider === 'openrouter') {
    headers['HTTP-Referer'] = location.origin;
    headers['X-Title'] = 'Isekai Idea Forge';
  }

  const send = () => request(`${s.baseUrl}/chat/completions`,
    { method: 'POST', headers, body: JSON.stringify(body) }, s.provider);

  let data;
  try {
    data = await send();
  } catch (err) {
    // Some models reject temperature or the token-limit parameter name; retry once without.
    if (err.status >= 400 && err.status < 500 && 'response_format' in body && /response_format|json/i.test(err.body || '')) {
      delete body.response_format; data = await send();
    } else if (err.status === 400 && /temperature/i.test(err.body || '') && 'temperature' in body) {
      delete body.temperature; data = await send();
    } else if (err.status === 400 && /max_tokens/i.test(err.body || '') && 'max_tokens' in body) {
      body.max_completion_tokens = body.max_tokens; delete body.max_tokens; data = await send();
    } else throw err;
  }

  noteFinish(data?.choices?.[0]?.finish_reason, ['length']);
  const msg = data?.choices?.[0]?.message;
  let text = msg?.content;
  if (Array.isArray(text)) text = text.map((c) => c.text || '').join('');
  if (!text) throw new Error('The model returned an empty reply. If it is a reasoning model, raise Max tokens in Settings.');
  return text;
}

async function chatAnthropic(s, system, user) {
  const headers = {
    'Content-Type': 'application/json',
    'x-api-key': s.apiKey,
    'anthropic-version': '2023-06-01',
    // Required for calling the API directly from a web page.
    'anthropic-dangerous-direct-browser-access': 'true',
  };
  const body = {
    model: s.model,
    max_tokens: s.maxTokens,
    temperature: s.temperature,
    system,
    messages: [{ role: 'user', content: user }],
  };
  const send = () => request(`${s.baseUrl}/messages`,
    { method: 'POST', headers, body: JSON.stringify(body) }, s.provider);
  let data;
  try { data = await send(); }
  catch (err) {
    if (err.status === 400 && /temperature/i.test(err.body || '')) { delete body.temperature; data = await send(); }
    else throw err;
  }
  noteFinish(data?.stop_reason, ['max_tokens']);
  const text = (data?.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  if (!text) throw new Error('Claude returned an empty reply.');
  return text;
}

async function chatGemini(s, system, user) {
  const model = s.model.replace(/^models\//, '');
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: user }] }],
    generationConfig: { temperature: s.temperature, maxOutputTokens: s.maxTokens },
  };
  if (s.json) body.generationConfig.responseMimeType = 'application/json';
  const data = await request(`${s.baseUrl}/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': s.apiKey },
    body: JSON.stringify(body),
  }, s.provider);
  const cand = data?.candidates?.[0];
  noteFinish(cand?.finishReason, ['MAX_TOKENS']);
  const text = (cand?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('');
  if (!text) {
    const why = cand?.finishReason || data?.promptFeedback?.blockReason || 'unknown reason';
    if (why === 'MAX_TOKENS') throw new Error('Gemini used up its token budget thinking before it wrote anything. Raise Max tokens in Settings (try 16000).');
    throw new Error(`Gemini returned no text (${why}).`);
  }
  return text;
}

// ---------------------------------------------------------------- models

export async function listModels(s) {
  const p = PROVIDERS[s.provider];
  if (!s.baseUrl) throw new Error('Set the server address first.');
  if (!s.apiKey && !p.keyOptional) throw new Error('Enter an API key first.');

  if (p.kind === 'anthropic') {
    const data = await request(`${s.baseUrl}/models?limit=100`, {
      headers: {
        'x-api-key': s.apiKey, 'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
    }, s.provider);
    return (data?.data || []).map((m) => m.id);
  }
  if (p.kind === 'gemini') {
    const data = await request(`${s.baseUrl}/models?pageSize=200`, {
      headers: { 'x-goog-api-key': s.apiKey },
    }, s.provider);
    return (data?.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => m.name.replace(/^models\//, ''));
  }
  const headers = {};
  if (s.apiKey) headers.Authorization = `Bearer ${s.apiKey}`;
  const data = await request(`${s.baseUrl}/models`, { headers }, s.provider);
  return (data?.data || []).map((m) => m.id).sort();
}
