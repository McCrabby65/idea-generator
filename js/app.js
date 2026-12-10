// app.js — UI wiring for Isekai Idea Forge.
import { PROVIDERS, chat, listModels, lastReply } from './providers.js';
import { OPTIONS, pick, rollIngredients } from './tables.js';
import {
  loadSettings, saveSettings, clearSettings, activeConfig, loadFavorites, saveFavorites,
} from './storage.js';

const $ = (id) => document.getElementById(id);
const RANDOM = '__random__';

let settings = loadSettings();
let favorites = loadFavorites();
let ingredients = rollIngredients();
let busy = false;

// ====================================================================== init

function fillSelect(el, values, withRandom = true) {
  el.innerHTML = '';
  if (withRandom) el.add(new Option('🎲 Random', RANDOM));
  values.forEach((v) => el.add(new Option(v, v)));
}

function init() {
  fillSelect($('optTone'), OPTIONS.tone);
  fillSelect($('optArrival'), OPTIONS.arrival);
  fillSelect($('optFormerLife'), OPTIONS.formerLife);
  fillSelect($('optCheat'), OPTIONS.cheat);

  const ps = $('setProvider');
  Object.entries(PROVIDERS).forEach(([id, p]) => ps.add(new Option(p.label, id)));

  renderIngredients();
  renderBadge();
  renderFavorites();
  bindEvents();

  // First visit: nudge toward settings.
  const cfg = activeConfig(settings);
  if (!cfg.apiKey && !PROVIDERS[cfg.provider].keyOptional) {
    setStatus('Welcome! Open ⚙ Settings to choose an AI provider and add your API key.');
  }
}

function bindEvents() {
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => switchTab(t.dataset.tab)));

  $('forgeForm').addEventListener('submit', (e) => { e.preventDefault(); generate(); });
  $('surpriseBtn').addEventListener('click', randomizeAll);
  $('rerollIngredients').addEventListener('click', () => { ingredients = rollIngredients(); renderIngredients(); });
  $('useIngredients').addEventListener('change', renderIngredients);

  $('openSettings').addEventListener('click', openSettings);
  $('setProvider').addEventListener('change', () => { stashDialogFields(lastDialogProvider); fillDialogForProvider($('setProvider').value); });
  $('toggleKey').addEventListener('click', () => {
    const k = $('setApiKey');
    k.type = k.type === 'password' ? 'text' : 'password';
    $('toggleKey').textContent = k.type === 'password' ? 'Show' : 'Hide';
  });
  $('setTemp').addEventListener('input', () => { $('tempOut').textContent = Number($('setTemp').value).toFixed(2); });
  $('fetchModels').addEventListener('click', fetchModelList);
  $('testConn').addEventListener('click', testConnection);
  $('settingsForm').addEventListener('submit', (e) => { e.preventDefault(); commitSettings(); $('settingsDialog').close(); toast('Settings saved'); });
  $('forgetAll').addEventListener('click', () => {
    if (!confirm('Remove all saved API keys and settings from this browser?')) return;
    clearSettings(); settings = loadSettings(); fillDialogForProvider(settings.provider); renderBadge();
    dialogMsg('All keys and settings removed from this browser.', 'ok');
  });

  $('exportFavs').addEventListener('click', exportFavorites);
  $('clearFavs').addEventListener('click', () => {
    if (!favorites.length || !confirm('Remove all favorite ideas?')) return;
    favorites = []; saveFavorites(favorites); renderFavorites(); rerenderStars();
  });

  $('closeExpand').addEventListener('click', () => $('expandDialog').close());
  $('copyExpand').addEventListener('click', () => copyText($('expandBody').dataset.raw || ''));
}

function switchTab(name) {
  document.querySelectorAll('.tab').forEach((t) => {
    const on = t.dataset.tab === name;
    t.classList.toggle('active', on); t.setAttribute('aria-selected', on);
  });
  $('tab-forge').hidden = name !== 'forge';
  $('tab-favorites').hidden = name !== 'favorites';
}

// ================================================================= settings

let lastDialogProvider = null;

function openSettings() {
  $('setTemp').value = settings.temperature;
  $('tempOut').textContent = Number(settings.temperature).toFixed(2);
  $('setMaxTokens').value = settings.maxTokens;
  // Work on a copy so Cancel (Esc) discards changes.
  dialogDraft = structuredClone(settings.perProvider);
  fillDialogForProvider(settings.provider);
  dialogMsg('');
  $('settingsDialog').showModal();
}

let dialogDraft = {};

function fillDialogForProvider(id) {
  const p = PROVIDERS[id];
  const cfg = dialogDraft[id] || {};
  lastDialogProvider = id;
  $('setProvider').value = id;

  $('setApiKey').value = cfg.apiKey || '';
  $('setApiKey').placeholder = p.keyOptional ? '(optional)' : 'Paste your API key';
  $('keyLink').hidden = !p.keyUrl;
  if (p.keyUrl) $('keyLink').href = p.keyUrl;

  $('rowLocal').hidden = !p.local;
  $('setHost').value = cfg.host || p.host || '';
  $('setPort').value = cfg.port || p.port || '';

  $('rowBaseUrl').hidden = !p.custom;
  $('setBaseUrl').value = cfg.baseUrl || '';

  $('setModel').value = cfg.model || p.defaultModel || '';
  $('setModel').placeholder = p.defaultModel || 'model name';
  $('modelList').innerHTML = '';
  (cfg.modelCache || []).forEach((m) => $('modelList').append(new Option(m)));
  dialogMsg('');
}

function stashDialogFields(id) {
  if (!id) return;
  const p = PROVIDERS[id];
  const prev = dialogDraft[id] || {};
  dialogDraft[id] = {
    ...prev,
    apiKey: $('setApiKey').value.trim(),
    model: $('setModel').value.trim(),
    ...(p.local ? { host: $('setHost').value.trim(), port: Number($('setPort').value) || p.port } : {}),
    ...(p.custom ? { baseUrl: $('setBaseUrl').value.trim() } : {}),
  };
}

function dialogConfig() {
  stashDialogFields(lastDialogProvider);
  const draft = {
    ...settings,
    provider: $('setProvider').value,
    temperature: Number($('setTemp').value),
    maxTokens: Number($('setMaxTokens').value) || 8192,
    perProvider: dialogDraft,
  };
  return { draft, cfg: activeConfig(draft) };
}

function commitSettings() {
  const { draft } = dialogConfig();
  settings = draft;
  if (!saveSettings(settings)) toast('Could not save — is browser storage blocked?');
  renderBadge();
  if ($('status').textContent.startsWith('Welcome')) setStatus('');
}

async function fetchModelList() {
  const { cfg } = dialogConfig();
  dialogMsg('<span class="spinner"></span>Fetching models…', '', true);
  try {
    const models = await listModels(cfg);
    dialogDraft[cfg.provider].modelCache = models;
    $('modelList').innerHTML = '';
    models.forEach((m) => $('modelList').append(new Option(m)));
    dialogMsg(models.length
      ? `Found ${models.length} models — click the Model box to pick one.`
      : 'The provider returned no models.', models.length ? 'ok' : 'error');
  } catch (err) {
    dialogMsg(err.message, 'error');
  }
}

async function testConnection() {
  const { cfg } = dialogConfig();
  dialogMsg('<span class="spinner"></span>Sending a test message…', '', true);
  try {
    const reply = await chat({ ...cfg, maxTokens: Math.max(256, Math.min(cfg.maxTokens, 1024)) },
      'You are a terse assistant.', 'Reply with exactly: The portal is open.');
    dialogMsg(`✓ Connected. ${PROVIDERS[cfg.provider].label} said: “${escapeHtml(reply.trim().slice(0, 120))}”`, 'ok', true);
  } catch (err) {
    dialogMsg(escapeHtml(err.message), 'error', true);
  }
}

function dialogMsg(msg, kind = '', html = false) {
  const el = $('settingsMsg');
  el.className = `status small ${kind}`;
  if (html) el.innerHTML = msg; else el.textContent = msg;
}

function renderBadge() {
  const cfg = activeConfig(settings);
  const p = PROVIDERS[cfg.provider];
  const ready = cfg.apiKey || p.keyOptional;
  $('providerBadge').textContent = `${p.label} · ${cfg.model || 'no model'}${ready ? '' : ' · no key'}`;
}

// ============================================================== generation

function randomizeAll() {
  ['optTone', 'optArrival', 'optFormerLife', 'optCheat'].forEach((id) => { $(id).value = RANDOM; });
  ingredients = rollIngredients();
  renderIngredients();
  generate();
}

function renderIngredients() {
  const on = $('useIngredients').checked;
  $('ingredientChips').closest('.ingredients').classList.toggle('off', !on);
  $('ingredientChips').innerHTML = `
    <span class="chip"><b>World quirk</b>${escapeHtml(ingredients.quirk)}</span>
    <span class="chip"><b>Complication</b>${escapeHtml(ingredients.complication)}</span>
    <span class="chip"><b>Object</b>${escapeHtml(ingredients.object)}</span>`;
}

// Resolve "Random" picks per idea so each idea in a batch differs.
function resolveChoice(id, pool) {
  const v = $(id).value;
  return v === RANDOM ? pick(pool) : v;
}

function buildPrompt(count) {
  const specs = [];
  for (let i = 0; i < count; i++) {
    specs.push({
      tone: resolveChoice('optTone', OPTIONS.tone),
      arrival: resolveChoice('optArrival', OPTIONS.arrival),
      formerLife: resolveChoice('optFormerLife', OPTIONS.formerLife),
      cheat: resolveChoice('optCheat', OPTIONS.cheat),
    });
  }
  const useIng = $('useIngredients').checked;
  const notes = $('optNotes').value.trim();
  const subvert = $('optSubvert').checked;

  const system = [
    'You are a seasoned light-novel editor and fantasy author who invents fresh isekai story premises.',
    'An isekai story moves a person from our world (or a life like ours) into another world.',
    'Your ideas are specific, vivid and usable as the seed of a real novel: concrete names, places, stakes and a clear engine for many chapters.',
    'Avoid generic filler ("a mysterious power", "an ancient evil") — name things and make them particular.',
    subvert ? 'Lean away from overused tropes (harems, generic demon lords, status-screen spam) unless you twist them in a surprising way.' : '',
    'Respond with JSON only — no markdown fences, no commentary.',
  ].filter(Boolean).join(' ');

  const lines = specs.map((s, i) =>
    `Idea ${i + 1}: tone = ${s.tone}; arrival = ${s.arrival}; former life = ${s.formerLife}; cheat/power = ${s.cheat}.`);

  const user = [
    `Create ${count} distinct isekai story idea${count > 1 ? 's' : ''}. Make each one clearly different from the others.`,
    '',
    ...lines,
    '',
    useIng ? [
      'Every idea must meaningfully use these dice-rolled ingredients (interpret them freely):',
      `- World quirk: ${ingredients.quirk}`,
      `- Complication: ${ingredients.complication}`,
      `- Object: ${ingredients.object}`,
      '',
    ].join('\n') : '',
    notes ? `Author's extra instructions: ${notes}\n` : '',
    'Return exactly this JSON shape:',
    `{"ideas":[{
  "title": "evocative series title",
  "tone": "the tone used",
  "logline": "one or two sentence pitch",
  "arrival": "how and why they end up in the other world",
  "protagonist": "who they were before and who they become; name them",
  "cheat": "their power or advantage AND its catch",
  "world": "the setting and what makes it distinct",
  "conflict": "the central problem driving the series",
  "cast": ["3 memorable supporting characters, each 'Name — one line'"],
  "twist": "a mid-series twist or reveal",
  "hook": "the opening scene of chapter one, in two sentences"
}]}`,
  ].join('\n');

  return { system, user };
}

async function generate() {
  if (busy) return;
  const cfg = activeConfig(settings, { json: true });
  const count = Number($('optCount').value) || 3;
  const { system, user } = buildPrompt(count);

  setBusy(true);
  setStatus(`<span class="spinner"></span>Opening a portal via ${escapeHtml(PROVIDERS[cfg.provider].label)}…`, '', true);
  let text = '';
  try {
    text = await chat(cfg, system, user);
    const ideas = parseIdeas(text);
    if (!ideas.length) {
      const why = lastReply.truncated
        ? `The reply was cut off by the Max tokens limit (${cfg.maxTokens}). Raise Max tokens in Settings, or ask for fewer ideas.`
        : 'The model replied, but no ideas could be read from it. Try again or pick a different model.';
      throw Object.assign(new Error(why), { raw: text });
    }
    renderIdeas(ideas);
    const note = lastReply.truncated ? ' (The reply was cut off, so some ideas may be missing — raise Max tokens in Settings.)' : '';
    setStatus(`Forged ${ideas.length} idea${ideas.length > 1 ? 's' : ''}. Star the ones worth keeping.${note}`, 'ok');
    // Fresh dice for next time so repeated clicks stay varied.
    ingredients = rollIngredients();
    renderIngredients();
  } catch (err) {
    showError(err.message, err.raw ?? '');
  } finally {
    setBusy(false);
  }
}

// Error message plus, when available, the model's raw reply for troubleshooting.
function showError(message, raw) {
  setStatus(escapeHtml(message), 'error', true);
  if (!raw) return;
  const details = document.createElement('details');
  details.className = 'raw-reply';
  details.innerHTML = `<summary>Show the model's raw reply</summary>
    <pre></pre>
    <button type="button" class="btn ghost small">Copy raw reply</button>`;
  details.querySelector('pre').textContent = raw;
  details.querySelector('button').addEventListener('click', () => copyText(raw));
  $('status').append(details);
}

// ------------------------------------------------------------- parsing
// Models wrap JSON in all sorts of things: code fences, <think> blocks, chatty
// intros, trailing commas, different key names, or a reply cut off mid-idea.
// This tries progressively harder to recover whatever ideas are there.

const KEY_ALIASES = {
  title: ['title', 'name', 'series_title', 'seriestitle', 'series', 'idea_title'],
  tone: ['tone', 'genre', 'mood'],
  logline: ['logline', 'log_line', 'pitch', 'premise', 'summary', 'hook_line'],
  arrival: ['arrival', 'how_they_arrive', 'transport', 'isekai_method', 'arrival_method'],
  protagonist: ['protagonist', 'hero', 'main_character', 'mc'],
  cheat: ['cheat', 'cheat_skill', 'power', 'ability', 'cheat_and_catch', 'skill'],
  world: ['world', 'setting', 'world_setting'],
  conflict: ['conflict', 'central_conflict', 'main_conflict', 'stakes'],
  cast: ['cast', 'supporting_cast', 'characters', 'side_characters'],
  twist: ['twist', 'mid_series_twist', 'reveal'],
  hook: ['hook', 'opening_hook', 'opening', 'opening_scene', 'first_chapter', 'chapter_one_hook'],
};

function normalizeIdea(obj) {
  const flat = {};
  for (const [k, v] of Object.entries(obj)) flat[k.toLowerCase().replace(/[\s-]+/g, '_')] = v;
  const out = {};
  for (const [field, aliases] of Object.entries(KEY_ALIASES)) {
    const hit = aliases.find((a) => flat[a] != null && flat[a] !== '');
    if (hit) out[field] = flat[hit];
  }
  if (typeof out.cast === 'string') out.cast = out.cast.split(/\n|;\s*/).map((x) => x.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);
  return out;
}

function tryJSON(str) {
  try { return JSON.parse(str); } catch { /* fall through */ }
  // Common repairs: trailing commas, smart quotes used as JSON quotes.
  const fixed = str.replace(/,\s*([}\]])/g, '$1').replace(/[“”]/g, '"');
  try { return JSON.parse(fixed); } catch { return null; }
}

// Pull every complete, balanced {...} object out of a string. Rescues the
// finished ideas from a reply that was cut off partway through.
function balancedObjects(str) {
  const found = [];
  let depth = 0, start = -1, inStr = false, esc = false;
  for (let i = 0; i < str.length; i++) {
    const c = str[i];
    if (inStr) {
      if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '{') { if (depth === 0) start = i; depth++; }
    else if (c === '}' && depth > 0) { depth--; if (depth === 0 && start >= 0) { found.push(str.slice(start, i + 1)); start = -1; } }
  }
  return found;
}

// Find the list of ideas inside whatever structure the model returned.
function findIdeaList(data) {
  if (!data || typeof data !== 'object') return [];
  if (Array.isArray(data)) {
    if (data.some((x) => x && typeof x === 'object' && normalizeIdea(x).title)) return data;
    for (const v of data) { const r = findIdeaList(v); if (r.length) return r; }
    return [];
  }
  if (normalizeIdea(data).title && !Object.values(data).some(Array.isArray)) return [data];
  for (const v of Object.values(data)) { const r = findIdeaList(v); if (r.length) return r; }
  return normalizeIdea(data).title ? [data] : [];
}

export function parseIdeas(text) {
  let t = String(text ?? '');
  t = t.replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '').trim();   // reasoning blocks
  const fence = t.match(/```(?:json|JSON)?\s*([\s\S]*?)```/);
  if (fence) t = fence[1].trim();
  else t = t.replace(/^```(?:json)?\s*/i, '');                                   // unclosed fence (cut off)

  let list = [];
  const whole = tryJSON(t);
  if (whole) list = findIdeaList(whole);

  if (!list.length) {
    const o1 = t.indexOf('{'), o2 = t.lastIndexOf('}');
    const a1 = t.indexOf('['), a2 = t.lastIndexOf(']');
    const slices = [];
    if (o1 !== -1 && o2 > o1) slices.push(t.slice(o1, o2 + 1));
    if (a1 !== -1 && a2 > a1) slices.push(t.slice(a1, a2 + 1));
    for (const sl of slices) { const d = tryJSON(sl); if (d) { list = findIdeaList(d); if (list.length) break; } }
  }

  if (!list.length) {
    // Salvage: the outer object is broken (often truncated), so look inside it
    // for complete idea objects.
    const inner = t.replace(/^\s*\{\s*"[^"]*"\s*:\s*\[/, '');
    list = balancedObjects(inner).map(tryJSON).filter((o) => o && normalizeIdea(o).title);
  }

  return list
    .filter((x) => x && typeof x === 'object')
    .map(normalizeIdea)
    .filter((x) => x.title)
    .map((x) => ({ ...x, id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()) }));
}

function setBusy(on) {
  busy = on;
  $('generateBtn').disabled = on;
  $('surpriseBtn').disabled = on;
  $('generateBtn').textContent = on ? 'Forging…' : 'Forge ideas';
}

function setStatus(msg, kind = '', html = false) {
  const el = $('status');
  el.className = `status ${kind}`;
  if (html) el.innerHTML = msg; else el.textContent = msg;
}

// ================================================================ rendering

let currentIdeas = [];

function renderIdeas(ideas) {
  currentIdeas = ideas;
  const wrap = $('results');
  wrap.innerHTML = '';
  ideas.forEach((idea) => wrap.append(ideaCard(idea, false)));
}

const FIELDS = [
  ['arrival', 'Arrival'], ['protagonist', 'Protagonist'], ['cheat', 'Cheat & catch'],
  ['world', 'World'], ['conflict', 'Conflict'], ['cast', 'Supporting cast'],
  ['twist', 'Twist'], ['hook', 'Opening hook'],
];

function ideaCard(idea, inFavorites) {
  const card = document.createElement('article');
  card.className = 'card';
  card.dataset.id = idea.id;
  const isFav = favorites.some((f) => f.id === idea.id);

  const dl = FIELDS.filter(([k]) => idea[k] && (!Array.isArray(idea[k]) || idea[k].length)).map(([k, label]) => {
    const v = idea[k];
    const body = Array.isArray(v)
      ? `<ul>${v.map((x) => `<li>${escapeHtml(asText(x))}</li>`).join('')}</ul>`
      : escapeHtml(asText(v));
    return `<div><dt>${label}</dt><dd>${body}</dd></div>`;
  }).join('');

  card.innerHTML = `
    <button class="star ${isFav ? 'on' : ''}" type="button" aria-label="${isFav ? 'Remove from' : 'Add to'} favorites" title="Favorite">${isFav ? '★' : '☆'}</button>
    ${idea.tone ? `<div class="tone">${escapeHtml(asText(idea.tone))}</div>` : ''}
    <h3>${escapeHtml(asText(idea.title))}</h3>
    ${idea.logline ? `<p class="logline">${escapeHtml(asText(idea.logline))}</p>` : ''}
    <dl>${dl}</dl>
    <div class="card-actions">
      <button type="button" class="btn ghost small" data-act="expand">Expand premise</button>
      <button type="button" class="btn ghost small" data-act="copy">Copy</button>
      ${inFavorites ? '<button type="button" class="btn ghost small danger" data-act="remove">Remove</button>' : ''}
    </div>`;

  card.querySelector('.star').addEventListener('click', () => toggleFavorite(idea));
  card.querySelector('[data-act="copy"]').addEventListener('click', () => copyText(ideaToMarkdown(idea)));
  card.querySelector('[data-act="expand"]').addEventListener('click', (e) => expandIdea(idea, e.currentTarget));
  card.querySelector('[data-act="remove"]')?.addEventListener('click', () => toggleFavorite(idea));
  return card;
}

function asText(v) {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'object') {
    if (v.name && v.description) return `${v.name} — ${v.description}`;
    return Object.values(v).join(' — ');
  }
  return String(v);
}

// ================================================================ favorites

function toggleFavorite(idea) {
  const i = favorites.findIndex((f) => f.id === idea.id);
  if (i >= 0) { favorites.splice(i, 1); toast('Removed from favorites'); }
  else { favorites.unshift({ ...idea, savedAt: new Date().toISOString() }); toast('Saved to favorites ★'); }
  saveFavorites(favorites);
  renderFavorites();
  rerenderStars();
}

function rerenderStars() {
  document.querySelectorAll('#results .card').forEach((card) => {
    const on = favorites.some((f) => f.id === card.dataset.id);
    const star = card.querySelector('.star');
    star.classList.toggle('on', on);
    star.textContent = on ? '★' : '☆';
    star.setAttribute('aria-label', `${on ? 'Remove from' : 'Add to'} favorites`);
  });
}

function renderFavorites() {
  $('favCount').textContent = favorites.length;
  const wrap = $('favorites');
  wrap.innerHTML = '';
  if (!favorites.length) {
    wrap.innerHTML = '<p class="empty">No favorites yet. Star an idea on the Forge tab to keep it here.</p>';
    return;
  }
  favorites.forEach((idea) => wrap.append(ideaCard(idea, true)));
}

function ideaToMarkdown(idea) {
  const out = [`## ${asText(idea.title)}`];
  if (idea.tone) out.push(`*${asText(idea.tone)}*`);
  if (idea.logline) out.push('', `> ${asText(idea.logline)}`);
  FIELDS.forEach(([k, label]) => {
    const v = idea[k];
    if (!v || (Array.isArray(v) && !v.length)) return;
    out.push('', `**${label}:**`);
    if (Array.isArray(v)) v.forEach((x) => out.push(`- ${asText(x)}`));
    else out.push(asText(v));
  });
  if (idea.expansion) out.push('', '### Expanded premise', '', idea.expansion);
  return out.join('\n');
}

function exportFavorites() {
  if (!favorites.length) { toast('No favorites to export'); return; }
  const md = `# Isekai Ideas\n\n_Exported ${new Date().toLocaleString()}_\n\n` +
    favorites.map(ideaToMarkdown).join('\n\n---\n\n') + '\n';
  const blob = new Blob([md], { type: 'text/markdown' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `isekai-ideas-${new Date().toISOString().slice(0, 10)}.md`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// =================================================================== expand

async function expandIdea(idea, btn) {
  if (idea.expansion) { showExpansion(idea); return; }
  const cfg = activeConfig(settings, { json: false });
  const label = btn.textContent;
  btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>Expanding…';
  const system = 'You are a developmental editor helping a novelist turn a premise into a workable series plan. Be concrete and specific. Use simple Markdown: ### headings, short paragraphs, and "-" bullet lists. No preamble.';
  const user = `Expand this isekai premise into a one-page series plan.\n\n${ideaToMarkdown(idea)}\n\nInclude these sections:\n### Book one in three acts\n### Chapter one beat sheet (6–8 beats)\n### Themes & what the story is really about\n### Running jokes or motifs\n### Where the series could go in later books`;
  try {
    const text = await chat(cfg, system, user);
    idea.expansion = text.trim();
    const fav = favorites.find((f) => f.id === idea.id);
    if (fav) { fav.expansion = idea.expansion; saveFavorites(favorites); }
    showExpansion(idea);
  } catch (err) {
    showError(err.message);
    toast('Expand failed — see message above');
  } finally {
    btn.disabled = false; btn.textContent = label;
  }
}

function showExpansion(idea) {
  $('expandTitle').textContent = asText(idea.title);
  $('expandBody').innerHTML = miniMarkdown(idea.expansion);
  $('expandBody').dataset.raw = `# ${asText(idea.title)}\n\n${idea.expansion}`;
  $('expandDialog').showModal();
}

// Tiny, safe Markdown renderer (escapes first, then formats).
function miniMarkdown(md) {
  const lines = escapeHtml(md).split('\n');
  let html = ''; let inList = false;
  const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|\W)\*(.+?)\*(?=\W|$)/g, '$1<em>$2</em>');
  for (const raw of lines) {
    const line = raw.trimEnd();
    const li = line.match(/^\s*(?:[-*]|\d+\.)\s+(.*)$/);
    if (li) { if (!inList) { html += '<ul>'; inList = true; } html += `<li>${inline(li[1])}</li>`; continue; }
    if (inList) { html += '</ul>'; inList = false; }
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) { html += `<h${h[1].length <= 3 ? 3 : 4}>${inline(h[2])}</h${h[1].length <= 3 ? 3 : 4}>`; continue; }
    if (line.trim()) html += `<p>${inline(line)}</p>`;
  }
  if (inList) html += '</ul>';
  return html;
}

// ================================================================== helpers

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('Copied to clipboard'); }
  catch { toast('Copy failed — your browser blocked clipboard access'); }
}

let toastTimer;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
}

init();
