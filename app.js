'use strict';
/* =========================================================
   パス辞書 — 疾患・症候ごとの「すること・検査」をまとめるノート
   データは端末内(IndexedDB)に保存し、GitHub の非公開リポジトリへ
   端末内で暗号化(AES-GCM)してから同期する。
   ========================================================= */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------------- icons ---------------- */
const circ = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const ICONS = {
  menu: 'M4 6h16M4 12h16M4 18h16',
  plus: 'M12 5v14M5 12h14',
  x: 'M18 6L6 18M6 6l12 12',
  settings: `M4 6h8M16 6h4M4 12h2M10 12h10M4 18h11M19 18h1${circ(14, 6, 2)}${circ(8, 12, 2)}${circ(17, 18, 2)}`,
  camera: `M5 7h1a2 2 0 0 0 2-2a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1a2 2 0 0 0 2 2h1a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2${circ(12, 13, 3)}`,
  scan: 'M4 8V6a2 2 0 0 1 2-2h2M4 16v2a2 2 0 0 0 2 2h2M16 4h2a2 2 0 0 1 2 2v2M16 20h2a2 2 0 0 0 2-2v-2M8 10h8M8 14h5',
  clipboard: 'M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 3h6v4H9z',
  'photo-plus': 'M15 8h.01M12.5 21H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v6.5M3 16l5-5c.93-.9 2.07-.9 3 0l4 4M14 14l1-1c.67-.64 1.44-.82 2.17-.54M16 19h6M19 16v6',
  dots: `${circ(5, 12, 1)}${circ(12, 12, 1)}${circ(19, 12, 1)}`,
  'chevron-left': 'M15 6l-6 6l6 6',
  'chevron-right': 'M9 6l6 6l-6 6',
  trash: 'M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3',
  list: 'M9 6h11M9 12h11M9 18h11M5 6v.01M5 12v.01M5 18v.01',
  'list-numbers': 'M11 6h9M11 12h9M12 18h8M4 16a2 2 0 1 1 4 0c0 .59-.5 1-1 1.5L4 20h4M6 10V4L4 6',
  sort: 'M4 6h9M4 12h7M4 18h5M17 4v16M14 17l3 3l3-3',
  crop: 'M8 5v10a1 1 0 0 0 1 1h10M5 8h10a1 1 0 0 1 1 1v10',
  edit: 'M4 20h4L18.5 9.5a2.83 2.83 0 0 0-4-4L4 16v4M13.5 6.5l4 4',
  tag: `${circ(7.5, 7.5, 1.5)}M3 6v5.17a2 2 0 0 0 .59 1.42l7.71 7.71a2.41 2.41 0 0 0 3.41 0l5.59-5.59a2.41 2.41 0 0 0 0-3.41L12.59 3.59A2 2 0 0 0 11.17 3H6a3 3 0 0 0-3 3`,
  upload: 'M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2M7 9l5-5l5 5M12 4v12',
  download: 'M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2M7 11l5 5l5-5M12 4v12',
};
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;
function applyIcons(root = document) { $$('[data-icon]', root).forEach(el => { el.insertAdjacentHTML('afterbegin', ic(el.dataset.icon)); el.removeAttribute('data-icon'); }); }

/* ---------------- settings ---------------- */
const DEFAULTS = {
  sidebarDocked: true, lastDoc: null, lastTab: {},
  ghOwner: '', ghRepo: '', ghToken: '', passphrase: '', geminiKey: '', geminiModel: 'gemini-flash-latest',
};
const S = Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem('pj.settings') || '{}'));
/* 設定は localStorage と IndexedDB の両方に保存する（片方が消えても、もう片方から戻す） */
const saveSettings = () => {
  localStorage.setItem('pj.settings', JSON.stringify(S));
  if (DB.db) DB.put('meta', { ...S }, 'settings').catch(() => {});
};

/* ---------------- IndexedDB ---------------- */
const DB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('path-jisho', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        d.createObjectStore('docs', { keyPath: 'id' });
        d.createObjectStore('blobs', { keyPath: 'id' });
        d.createObjectStore('meta');
      };
      r.onsuccess = () => { DB.db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  tx(store, mode, fn) {
    return new Promise((res, rej) => {
      const t = DB.db.transaction(store, mode);
      const req = fn(t.objectStore(store));
      let out;
      if (req) req.onsuccess = () => { out = req.result; };
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  },
  all: s => DB.tx(s, 'readonly', st => st.getAll()),
  get: (s, k) => DB.tx(s, 'readonly', st => st.get(k)),
  put: (s, v, k) => DB.tx(s, 'readwrite', st => (k === undefined ? st.put(v) : st.put(v, k))),
  del: (s, k) => DB.tx(s, 'readwrite', st => st.delete(k)),
};
const getDeleted = async () => (await DB.get('meta', 'deleted')) || {};
const setDeleted = d => DB.put('meta', d, 'deleted');

/* ---------------- state ---------------- */
const PRESET_TABS = ['救急', '入院当日', '入院中', '退院前'];
const LABMAP_ID = '_labmap';          // 検査名の読み替え（記事と同じ仕組みで保存・同期する）
let docs = [];
let cur = null;
let curTabId = null;
let query = '';
const urlCache = new Map();           // blob id -> object URL
const isHidden = d => d.id === LABMAP_ID;
const realDocs = () => docs.filter(d => !isHidden(d));
const curTab = () => cur?.tabs.find(t => t.id === curTabId) || null;
const labUserText = () => docs.find(d => d.id === LABMAP_ID)?.text || '';

function newDocObj(title = '', tabNames = PRESET_TABS) {
  const now = Date.now();
  return { id: uid(), title, aliases: '', tabs: tabNames.map(name => ({ id: uid(), name, html: '' })), images: {}, createdAt: now, updatedAt: now };
}
function normalizeDoc(d) {
  const o = Object.assign({ title: '', aliases: '', tabs: [], images: {}, createdAt: 0, updatedAt: 0 }, d);
  if (!o.images || Array.isArray(o.images)) o.images = {};
  if (!Array.isArray(o.tabs)) o.tabs = [];
  return o;
}
const byTitle = (a, b) => (a.title || '').localeCompare(b.title || '', 'ja');

/* ---------------- 検索用の正規化 ---------------- */
function norm(s) {
  return String(s || '').normalize('NFKC').toLowerCase()
    .replace(/[ァ-ヶ]/g, k => String.fromCharCode(k.charCodeAt(0) - 0x60))
    .replace(/[\s　・･\-‐‑–—−_ー]/g, '');
}

/* ---------------- sanitize（保存する形にする） ---------------- */
const ALLOWED = new Set(['H2', 'H3', 'UL', 'OL', 'LI', 'DIV', 'P', 'BR', 'B', 'STRONG', 'U']);
function sanitize(html) {
  const doc = new DOMParser().parseFromString(`<body>${html || ''}</body>`, 'text/html');
  const walk = n => {
    [...n.childNodes].forEach(c => {
      if (c.nodeType === 1) {
        if (/^(SCRIPT|STYLE|IMG|IFRAME|OBJECT|VIDEO|AUDIO|SVG|META|LINK|BUTTON|INPUT)$/.test(c.tagName)) { c.remove(); return; }
        if (c.classList.contains('imgrow')) {
          const ids = (c.getAttribute('data-ids') || '').split(/\s+/).filter(Boolean);
          if (!ids.length) { c.remove(); return; }
          const d = doc.createElement('div'); d.className = 'imgrow'; d.setAttribute('data-ids', ids.join(' '));
          c.replaceWith(d); return;
        }
        if (c.tagName === 'A' && c.classList.contains('wl')) { c.replaceWith(doc.createTextNode(`[[${c.getAttribute('data-t') || c.textContent}]]`)); return; }
        if (c.tagName === 'H1') { const h = doc.createElement('h2'); h.append(...c.childNodes); c.replaceWith(h); walk(h); return; }
        if (/^H[4-6]$/.test(c.tagName)) { const h = doc.createElement('h3'); h.append(...c.childNodes); c.replaceWith(h); walk(h); return; }
        if (c.tagName === 'I' || c.tagName === 'EM') { c.replaceWith(...c.childNodes); return; }
        walk(c);
        if (!ALLOWED.has(c.tagName)) { c.replaceWith(...c.childNodes); return; }
        [...c.attributes].forEach(a => c.removeAttribute(a.name));
      } else if (c.nodeType !== 3) c.remove();
    });
  };
  walk(doc.body);
  return doc.body.innerHTML;
}
const htmlToText = html => { const d = document.createElement('div'); d.innerHTML = html || ''; return d.innerText || d.textContent || ''; };

/* 本文を「行」に分ける（検索結果から、その行へ飛ぶのに使う）。保存した形でも、画面の形でも同じ数え方になる */
function lineBlocks(root) {
  const out = [];
  [...root.children].forEach(el => {
    const t = el.tagName;
    if (t === 'UL' || t === 'OL') [...el.children].forEach(li => { if (li.tagName === 'LI') out.push(li); });
    else out.push(el);
  });
  return out;
}

/* =========================================================
   UI: sidebar
   ========================================================= */
const wideMQ = matchMedia('(min-width: 900px)');
const isWide = () => wideMQ.matches;
function applyLayout() {
  document.body.classList.toggle('wide', isWide());
  document.body.classList.toggle('sb-open', isWide() ? S.sidebarDocked : document.body.classList.contains('sb-open-narrow'));
}
function openSidebar() { if (isWide()) { S.sidebarDocked = true; saveSettings(); } else document.body.classList.add('sb-open-narrow'); applyLayout(); }
function closeSidebar() { if (isWide()) { S.sidebarDocked = false; saveSettings(); } else document.body.classList.remove('sb-open-narrow'); applyLayout(); }
const sidebarOpen = () => document.body.classList.contains('sb-open');
wideMQ.addEventListener('change', applyLayout);

function markText(text, q) {
  const t = String(text);
  const i = t.toLowerCase().indexOf(q.trim().toLowerCase());
  if (!q.trim() || i < 0) return esc(t);
  return esc(t.slice(0, i)) + '<mark>' + esc(t.slice(i, i + q.trim().length)) + '</mark>' + esc(t.slice(i + q.trim().length));
}

/* 検索：記事名・別名で当たったもの → 本文で当たった行 */
let searchCache = new Map();   // doc id -> { u, lines: [{ tabId, tabName, head, text, idx }] }
function docLines(d) {
  const c = searchCache.get(d.id);
  if (c && c.u === d.updatedAt) return c.lines;
  const lines = [];
  d.tabs.forEach(tab => {
    const box = document.createElement('div');
    box.innerHTML = tab.html || '';
    let head = '';
    lineBlocks(box).forEach((el, idx) => {
      let text;
      if (el.classList?.contains('imgrow')) text = (el.getAttribute('data-ids') || '').split(/\s+/).map(id => d.images[id]?.caption || '').filter(Boolean).join('　');
      else text = (el.textContent || '').replace(/\[\[([^\[\]]+)\]\]/g, '$1').trim();
      if (/^H[23]$/.test(el.tagName)) head = text;
      if (text) lines.push({ tabId: tab.id, tabName: tab.name, head: /^H[23]$/.test(el.tagName) ? '' : head, text, idx });
    });
  });
  searchCache.set(d.id, { u: d.updatedAt, lines });
  return lines;
}
function renderList() {
  const q = query.trim();
  const list = realDocs().sort(byTitle);
  let html = '';
  if (!q) {
    html = list.map(d => `<button class="di${cur && cur.id === d.id ? ' on' : ''}" data-id="${d.id}">${esc(d.title || '無題')}</button>`).join('')
      || '<div class="list-empty">記事がありません</div>';
  } else {
    const nq = norm(q);
    const titleHits = list.filter(d => norm(d.title).includes(nq) || d.aliases.split(/[、,，\n]/).some(a => a.trim() && norm(a).includes(nq)));
    const hitIds = new Set(titleHits.map(d => d.id));
    // 別名で当たった記事は、記事名でも本文を探す（stroke → 本文の「脳梗塞」も拾う）
    const terms = [nq];
    titleHits.forEach(d => { const t = norm(d.title); if (t && !terms.includes(t)) terms.push(t); });
    const bodyHits = [];
    for (const d of list) {
      for (const ln of docLines(d)) {
        const nt = norm(ln.text);
        if (terms.some(t => nt.includes(t))) bodyHits.push({ d, ln });
        if (bodyHits.length >= 80) break;
      }
      if (bodyHits.length >= 80) break;
    }
    if (titleHits.length) html += titleHits.map(d => `<button class="di${cur && cur.id === d.id ? ' on' : ''}" data-id="${d.id}">${markText(d.title || '無題', q)}</button>`).join('');
    if (bodyHits.length) {
      html += `<div class="list-h">本文</div>`;
      html += bodyHits.map(({ d, ln }) => `<button class="hit" data-id="${d.id}" data-tab="${ln.tabId}" data-idx="${ln.idx}">
        <div class="w">${esc([d.title, ln.tabName, ln.head].filter(Boolean).join('・'))}</div><div class="x">${markText(ln.text, q)}</div></button>`).join('');
    }
    if (!titleHits.length && !bodyHits.length) html = '<div class="list-empty">見つかりません</div>';
    void hitIds;
  }
  $('#docList').innerHTML = html;
}
$('#docList').addEventListener('click', e => {
  const b = e.target.closest('.di, .hit'); if (!b) return;
  if (b.classList.contains('hit')) openDoc(b.dataset.id, b.dataset.tab, +b.dataset.idx);
  else openDoc(b.dataset.id);
  if (!isWide()) closeSidebar();
});
$('#search').addEventListener('input', e => { query = e.target.value; renderList(); });
$('#sbToggle').addEventListener('click', () => (sidebarOpen() ? closeSidebar() : openSidebar()));
$('#scrim').addEventListener('click', closeSidebar);
$('#newDoc').addEventListener('click', () => createDoc());
$('#emptyNew').addEventListener('click', () => createDoc());

/* 左端からスワイプで一覧を出す / 左へスワイプで閉じる */
let swipe = null;
document.addEventListener('touchstart', e => {
  if (!$('#viewer').hidden || !$('#modal').hidden || $('#cam') || e.touches.length !== 1) { swipe = null; return; }
  const t = e.touches[0];
  if (!sidebarOpen() && t.clientX < 30) swipe = { x: t.clientX, y: t.clientY, mode: 'open' };
  else if (sidebarOpen() && !isWide()) swipe = { x: t.clientX, y: t.clientY, mode: 'close' };
  else swipe = null;
}, { passive: true });
document.addEventListener('touchmove', e => {
  if (!swipe) return;
  const t = e.touches[0], dx = t.clientX - swipe.x, dy = t.clientY - swipe.y;
  if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) { swipe = null; return; }
  if (swipe.mode === 'open' && dx > 45) { openSidebar(); swipe = null; }
  else if (swipe.mode === 'close' && dx < -60) { closeSidebar(); swipe = null; }
}, { passive: true });
document.addEventListener('touchend', () => { swipe = null; });

/* =========================================================
   記事・タブ
   ========================================================= */
/* ＋で白紙の記事を作り、タイトル欄にカーソルを置く */
async function createDoc() {
  const d = newDocObj('', ['救急']);
  docs.push(d); await DB.put('docs', d);
  await openDoc(d.id);
  if (!isWide()) closeSidebar();
  $('#titleIn').focus();
}
/* 何も書かずに離れた白紙の記事は残さない */
function isBlankDoc(d) {
  return !d.title.trim() && !d.aliases.trim() && !Object.keys(d.images).length && d.tabs.every(t => !htmlToText(t.html).trim());
}

/* タイトルと別名（タイトルの下にチップで並べる） */
const aliasList = d => d.aliases.split(/[、,，\n]/).map(x => x.trim()).filter(Boolean);
function renderHead() {
  if (!cur) return;
  const ti = $('#titleIn');
  if (document.activeElement !== ti || ti.dataset.id !== cur.id) { ti.value = cur.title; ti.dataset.id = cur.id; }
  $('#aliasChips').innerHTML = aliasList(cur).map((a, i) => `<span class="al-chip">${esc(a)}<button data-i="${i}" aria-label="${esc(a)}を消す">${ic('x')}</button></span>`).join('');
}
$('#titleIn').addEventListener('input', e => { if (!cur) return; cur.title = e.target.value.trim(); touch(); renderList(); });
$('#titleIn').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('#aliasIn').focus(); } });
function addAliases(text) {
  const add = text.split(/[、,，\n]/).map(x => x.trim()).filter(Boolean);
  if (!cur || !add.length) return;
  const list = aliasList(cur);
  for (const a of add) if (!list.some(x => norm(x) === norm(a))) list.push(a);
  cur.aliases = list.join('、'); touch(); renderHead(); renderList();
}
const aliasIn = $('#aliasIn');
aliasIn.addEventListener('keydown', e => {
  if (e.isComposing) return;
  if (e.key === 'Enter') {
    e.preventDefault();
    if (aliasIn.value.trim()) { addAliases(aliasIn.value); aliasIn.value = ''; }
    else editor.focus();
  } else if (e.key === 'Backspace' && !aliasIn.value && cur) {
    const list = aliasList(cur); if (!list.length) return;
    list.pop(); cur.aliases = list.join('、'); touch(); renderHead(); renderList();
  }
});
aliasIn.addEventListener('input', () => {
  if (/[、,，]/.test(aliasIn.value)) { addAliases(aliasIn.value); aliasIn.value = ''; }
});
aliasIn.addEventListener('blur', () => { if (aliasIn.value.trim()) { addAliases(aliasIn.value); aliasIn.value = ''; } });
$('#aliasChips').addEventListener('click', e => {
  const b = e.target.closest('button[data-i]'); if (!b || !cur) return;
  const list = aliasList(cur); list.splice(+b.dataset.i, 1);
  cur.aliases = list.join('、'); touch(); renderHead(); renderList();
});
$('#aliasBox').addEventListener('click', e => { if (e.target === e.currentTarget) aliasIn.focus(); });

async function openDoc(id, tabId, lineIdx) {
  if (cur) { captureEditor(); edited = false; await flushSave(); }
  if (cur && cur.id !== id) {
    if (isBlankDoc(cur)) { const del = await getDeleted(); del[cur.id] = Date.now(); await setDeleted(del); await removeDocLocal(cur.id); }
    else await gcImages(cur);
  }
  cur = docs.find(d => d.id === id && !isHidden(d)) || null;
  S.lastDoc = cur ? cur.id : null;
  if (cur) {
    const want = tabId || S.lastTab[cur.id];
    curTabId = (cur.tabs.find(t => t.id === want) || cur.tabs[0])?.id || null;
    S.lastTab[cur.id] = curTabId;
  }
  saveSettings();
  renderAll();
  $('#scroller').scrollTop = 0;
  if (lineIdx !== undefined && lineIdx !== null) {
    const el = lineBlocks(editor)[lineIdx];
    if (el) {
      $('#scroller').scrollTop = Math.max(0, el.offsetTop - 60);
      el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1700);
    }
  }
}

function renderAll() {
  renderList();
  const has = !!cur;
  $('#emptyView').hidden = has;
  $('#docView').hidden = !has;
  $('#moreBtn').hidden = !has;
  renderHead();
  renderTabs();
  if (has) loadEditor();
}

function renderTabs() {
  if (!cur) { $('#tabs').innerHTML = ''; return; }
  $('#tabs').innerHTML = cur.tabs.map(t => `<button class="tab${t.id === curTabId ? ' on' : ''}" data-id="${t.id}">${esc(t.name)}</button>`).join('');
  $('#tabs').hidden = !cur.tabs.length;
  $('#tabs').style.setProperty('--n', cur.tabs.length);
}
let tabPressFired = false;
$('#tabs').addEventListener('click', async e => {
  if (tabPressFired) { tabPressFired = false; e.preventDefault(); return; }
  const b = e.target.closest('.tab'); if (!b || !cur || b.dataset.id === curTabId) return;
  captureEditor(); await flushSave();
  curTabId = b.dataset.id; S.lastTab[cur.id] = curTabId; saveSettings();
  renderTabs(); loadEditor(); $('#scroller').scrollTop = 0;
});
function insertTab(name) {
  const t = { id: uid(), name, html: '' };
  const pi = PRESET_TABS.indexOf(name);
  if (pi < 0) cur.tabs.push(t);
  else {
    let at = 0;
    cur.tabs.forEach((x, i) => { const xi = PRESET_TABS.indexOf(x.name); if (xi >= 0 && xi < pi) at = i + 1; });
    cur.tabs.splice(at, 0, t);
  }
  return t;
}
$('#tabAdd').addEventListener('click', e => {
  if (!cur) return;
  const missing = PRESET_TABS.filter(n => !cur.tabs.some(t => t.name === n));
  const items = missing.map(n => [`p:${n}`, 'plus', n]);
  if (items.length) items.push(['-']);
  items.push(['custom', 'edit', '名前をつけて追加']);
  showMenu(e.currentTarget, items, async act => {
    let name = act.startsWith('p:') ? act.slice(2) : '';
    if (act === 'custom') { name = (prompt('タブの名前') || '').trim(); if (!name) return; }
    captureEditor(); await flushSave();
    const t = insertTab(name);
    curTabId = t.id; S.lastTab[cur.id] = t.id; saveSettings();
    touch(); renderTabs(); loadEditor();
  });
});

/* タブを右クリック（iPhone・iPad は長押し）で、名前の変更・削除 */
function tabMenu(btn) {
  const t = cur?.tabs.find(x => x.id === btn.dataset.id); if (!t) return;
  showMenu(btn, [['tab-rename', 'edit', '名前を変える'], ['tab-del', 'trash', 'このタブを消す', 'danger-btn']], async act => {
    if (act === 'tab-rename') renameTab(t);
    if (act === 'tab-del') deleteTab(t);
  });
}
$('#tabs').addEventListener('contextmenu', e => {
  const b = e.target.closest('.tab'); if (!b) return;
  e.preventDefault(); tabMenu(b);
});
let tabPress = null;
$('#tabs').addEventListener('touchstart', e => {
  const b = e.target.closest('.tab'); if (!b || e.touches.length !== 1) return;
  const t0 = e.touches[0];
  tabPress = { x: t0.clientX, y: t0.clientY, timer: setTimeout(() => { tabPress = null; tabPressFired = true; navigator.vibrate?.(10); tabMenu(b); }, 500) };
}, { passive: true });
$('#tabs').addEventListener('touchmove', e => {
  if (!tabPress) return;
  const t0 = e.touches[0];
  if (Math.hypot(t0.clientX - tabPress.x, t0.clientY - tabPress.y) > 10) { clearTimeout(tabPress.timer); tabPress = null; }
}, { passive: true });
['touchend', 'touchcancel'].forEach(ev => $('#tabs').addEventListener(ev, () => { if (tabPress) { clearTimeout(tabPress.timer); tabPress = null; } }));
function renameTab(t) {
  const v = prompt('タブの名前', t.name); if (v === null || !v.trim()) return;
  t.name = v.trim(); touch(); renderTabs();
}
async function deleteTab(t) {
  if (t.id === curTabId) captureEditor();
  if (cur.tabs.length <= 1) { toast('最後のタブは消せません'); return; }
  if (htmlToText(t.html).trim() && !confirm(`タブ「${t.name}」と、その中身を消します。`)) return;
  cur.tabs = cur.tabs.filter(x => x.id !== t.id);
  if (t.id === curTabId) { curTabId = cur.tabs[0].id; S.lastTab[cur.id] = curTabId; saveSettings(); loadEditor(); }
  touch(); await gcImages(cur); renderTabs();
}

/* その他メニュー */
$('#moreBtn').addEventListener('click', e => {
  if (!cur) return;
  const t = curTab();
  const items = [];
  if (t) items.push(['tab-rename', 'edit', `タブ「${t.name}」の名前を変える`], ['tab-del', 'trash', `タブ「${t.name}」を消す`]);
  items.push(['-'], ['delete', 'trash', 'この記事を削除', 'danger-btn']);
  showMenu(e.currentTarget, items, async act => {
    if (act === 'tab-rename') renameTab(t);
    if (act === 'tab-del') deleteTab(t);
    if (act === 'delete') {
      if (!confirm(`「${cur.title || '無題'}」を削除します。同期しているすべての端末から消えます。`)) return;
      await deleteDoc(cur.id);
    }
  });
});
function showMenu(anchor, items, onPick) {
  const m = $('#menu');
  m.innerHTML = items.map(([a, i, label, cls]) => (a === '-' ? '<hr>' : `<button data-a="${esc(a)}" class="${cls || ''}">${ic(i)}${esc(label)}</button>`)).join('');
  m.hidden = false;
  const r = anchor.getBoundingClientRect();
  m.style.top = `${Math.min(r.bottom + 6, innerHeight - m.offsetHeight - 8)}px`;
  m.style.left = `${Math.max(8, Math.min(r.right - m.offsetWidth, innerWidth - m.offsetWidth - 8))}px`;
  const close = () => { m.hidden = true; document.removeEventListener('pointerdown', outside, true); };
  const outside = ev => { if (!m.contains(ev.target)) close(); };
  setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
  m.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; close(); onPick(b.dataset.a); };
}

async function deleteDoc(id) {
  const del = await getDeleted(); del[id] = Date.now(); await setDeleted(del);
  await removeDocLocal(id);
  cur = null;
  const next = realDocs().sort(byTitle)[0];
  if (next) openDoc(next.id); else renderAll();
  scheduleSync(1500);
}
async function removeDocLocal(id) {
  const d = docs.find(x => x.id === id);
  if (d) for (const imgId of Object.keys(d.images)) { await DB.del('blobs', imgId); revokeUrl(imgId); }
  await DB.del('docs', id);
  docs = docs.filter(x => x.id !== id);
  searchCache.delete(id);
}
/* どのタブからも使われなくなった画像を片付ける */
async function gcImages(d) {
  if (!d) return;
  const used = new Set();
  d.tabs.forEach(t => (t.html || '').replace(/data-ids="([^"]*)"/g, (_, ids) => { ids.split(/\s+/).forEach(x => x && used.add(x)); return ''; }));
  let changed = false;
  for (const id of Object.keys(d.images)) if (!used.has(id)) { delete d.images[id]; await DB.del('blobs', id); revokeUrl(id); changed = true; }
  if (changed) { d.updatedAt = Date.now(); await DB.put('docs', d); scheduleSync(); }
}

/* =========================================================
   Editor
   ========================================================= */
const editor = $('#editor');
try { document.execCommand('defaultParagraphSeparator', false, 'div'); } catch {}
let savedRange = null;
let lastBlock = null;
document.addEventListener('selectionchange', () => {
  const sel = getSelection();
  if (sel.rangeCount && editor.contains(sel.anchorNode)) {
    savedRange = sel.getRangeAt(0).cloneRange();
    const b = topBlock(sel.anchorNode);
    const line = lineOf(sel.anchorNode);
    if (lastBlock && lastBlock !== line && lastBlock.isConnected) decorateBlock(lastBlock);
    lastBlock = line;
    void b;
    updateToolState();
  }
});
function restoreSel() {
  editor.focus({ preventScroll: true });
  if (savedRange && editor.contains(savedRange.startContainer)) { const s = getSelection(); s.removeAllRanges(); s.addRange(savedRange); }
}
/* エディタ直下のかたまり（div・見出し・リスト・画像の列） */
function topBlock(node) {
  while (node && node.parentNode !== editor) { if (node === editor || !node.parentNode) return null; node = node.parentNode; }
  return node || null;
}
/* 1行（div・見出し・li） */
function lineOf(node) {
  while (node && node !== editor) { if (node.nodeType === 1 && /^(H2|H3|DIV|P|LI)$/.test(node.tagName) && (node.parentNode === editor || node.tagName === 'LI')) return node; node = node.parentNode; }
  return null;
}

function loadEditor() {
  const t = curTab();
  editor.innerHTML = t ? sanitize(t.html) : '';
  editor.contentEditable = t ? 'true' : 'false';
  savedRange = null; lastBlock = null;
  hydrateImages();
  decorateAll();
  buildToc();
}
function captureEditor() {
  const t = curTab();
  if (!cur || !t) return;
  t.html = sanitize(editor.innerHTML);
}
editor.addEventListener('input', e => {
  if (!cur) return;
  fixLine();
  if (!e.isComposing) setTimeout(autoBullet, 0);
  edited = true; touch(); tocSoon();
});
editor.addEventListener('compositionend', () => setTimeout(autoBullet, 0));
/* 区分の行で改行すると、新しい行に「区分：」の見た目が引き継がれてしまうので外す */
function fixLine() {
  const l = lineOf(getSelection().anchorNode);
  if (!l) return;
  [l, l.previousElementSibling, l.nextElementSibling].forEach(x => {
    if (!x || !x.classList?.contains('kv')) return;
    const lb = x.querySelector(':scope > .lb');
    if (!lb || !lb.textContent.trim()) { if (lb) lb.remove(); x.classList.remove('kv'); }
  });
}
/* 行頭に「・」を打ったら点の箇条書きにする */
function autoBullet() {
  const sel = getSelection();
  if (!sel.rangeCount || !sel.isCollapsed) return;
  const l = lineOf(sel.anchorNode);
  if (!l || l.parentNode !== editor || l.tagName !== 'DIV' || l.classList.contains('imgrow')) return;
  const pre = document.createRange(); pre.selectNodeContents(l); pre.setEnd(sel.anchorNode, sel.anchorOffset);
  if (!/^[・･]$/.test(pre.toString())) return;
  const tw = document.createTreeWalker(l, NodeFilter.SHOW_TEXT);
  let tn; while ((tn = tw.nextNode()) && !tn.nodeValue) {}
  if (!tn || !/^[・･]/.test(tn.nodeValue)) return;
  tn.nodeValue = tn.nodeValue.slice(1);
  if (!l.textContent) l.innerHTML = '<br>';
  const r = document.createRange();
  if (tn.isConnected) r.setStart(tn, 0); else r.setStart(l, 0);
  r.collapse(true); sel.removeAllRanges(); sel.addRange(r);
  document.execCommand('insertUnorderedList');
  edited = true; touch();
}
/* 下の余白をタップしたら、最後に空の行を足してそこから書けるようにする */
$('#scroller').addEventListener('click', e => {
  if (!cur || !curTab() || (e.target !== editor && e.target !== $('#scroller'))) return;
  const last = editor.lastElementChild;
  if (last && e.clientY <= last.getBoundingClientRect().bottom) return;
  let target = last;
  if (!last || last.tagName !== 'DIV' || last.classList.contains('imgrow') || last.classList.contains('kv') || last.textContent.trim()) {
    target = document.createElement('div'); target.innerHTML = '<br>'; editor.append(target);
  }
  editor.focus({ preventScroll: true });
  const r = document.createRange(); r.selectNodeContents(target); r.collapse(false);
  const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
});
editor.addEventListener('blur', () => { if (lastBlock && lastBlock.isConnected) decorateBlock(lastBlock); });
editor.addEventListener('keydown', e => {
  if (e.key === 'Backspace' && !e.isComposing && e.keyCode !== 229 && getSelection().isCollapsed) {
    const li = getSelection().anchorNode && (getSelection().anchorNode.nodeType === 1 ? getSelection().anchorNode : getSelection().anchorNode.parentNode).closest('li');
    if (li && editor.contains(li) && !li.textContent.replace(/\u200b/g, '') && !li.querySelector('ul,ol')) {
      e.preventDefault();
      document.execCommand(li.parentNode.tagName === 'OL' ? 'insertOrderedList' : 'insertUnorderedList');
      editor.dispatchEvent(new Event('input'));
      return;
    }
  }
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
    const b = lineOf(getSelection().anchorNode);
    if (b && /^H[23]$/.test(b.tagName)) {
      setTimeout(() => {
        const nb = lineOf(getSelection().anchorNode);
        if (nb && /^H[23]$/.test(nb.tagName) && !nb.textContent.trim()) document.execCommand('formatBlock', false, '<div>');
      }, 0);
    }
  }
});
editor.addEventListener('paste', e => {
  const files = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'));
  e.preventDefault();
  if (files.length) { addImages(files); return; }
  const t = (e.clipboardData || window.clipboardData).getData('text/plain');
  document.execCommand('insertText', false, t);
});
editor.addEventListener('dragover', e => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
editor.addEventListener('drop', e => {
  const files = [...(e.dataTransfer?.files || [])].filter(f => f.type.startsWith('image/'));
  if (!files.length) return;
  e.preventDefault();
  const r = document.caretRangeFromPoint?.(e.clientX, e.clientY);
  if (r && editor.contains(r.startContainer)) savedRange = r;
  addImages(files);
});
editor.addEventListener('click', e => {
  const th = e.target.closest('.thumb');
  if (th) { e.preventDefault(); const row = th.closest('.imgrow'); const ids = row.dataset.ids.split(/\s+/).filter(Boolean); openViewer(row, ids.indexOf(th.dataset.id)); return; }
  const wl = e.target.closest('.wl');
  if (wl) {
    e.preventDefault();
    const name = wl.dataset.t;
    const d = realDocs().find(x => norm(x.title) === norm(name)) || realDocs().find(x => x.aliases.split(/[、,，]/).some(a => a.trim() && norm(a) === norm(name)));
    if (d) openDoc(d.id); else toast(`「${name}」の記事はまだありません`);
  }
});

function keepFocus(btn, fn) {
  btn.addEventListener('mousedown', e => e.preventDefault());
  btn.addEventListener('click', fn);
}
function toggleHeading(tag) {
  restoreSel();
  const b = lineOf(getSelection().anchorNode);
  const inH = b && b.tagName === tag.toUpperCase();
  document.execCommand('formatBlock', false, inH ? '<div>' : `<${tag}>`);
  editor.dispatchEvent(new Event('input'));
}
keepFocus($('#btnH2'), () => toggleHeading('h2'));
keepFocus($('#btnH3'), () => toggleHeading('h3'));
keepFocus($('#btnOl'), () => { restoreSel(); document.execCommand('insertOrderedList'); editor.dispatchEvent(new Event('input')); });
keepFocus($('#btnUl'), () => { restoreSel(); document.execCommand('insertUnorderedList'); editor.dispatchEvent(new Event('input')); });
keepFocus($('#btnB'), () => { restoreSel(); document.execCommand('bold'); editor.dispatchEvent(new Event('input')); updateToolState(); });
keepFocus($('#btnU'), () => { restoreSel(); document.execCommand('underline'); editor.dispatchEvent(new Event('input')); updateToolState(); });
keepFocus($('#btnSort'), () => sortSection());
$('#btnScan').addEventListener('mousedown', e => e.preventDefault());
$('#btnScan').addEventListener('click', startScan);
$('#imgInput').addEventListener('change', async e => { const f = [...e.target.files]; e.target.value = ''; await addImages(f); });
function updateToolState() {
  let b = false, u = false, h2 = false, h3 = false;
  try { b = document.queryCommandState('bold'); u = document.queryCommandState('underline'); } catch {}
  const sel = getSelection();
  if (sel.rangeCount && editor.contains(sel.anchorNode)) { const l = lineOf(sel.anchorNode); h2 = l?.tagName === 'H2'; h3 = l?.tagName === 'H3'; }
  $('#btnB').classList.toggle('on', b); $('#btnU').classList.toggle('on', u);
  $('#btnH2').classList.toggle('on', h2); $('#btnH3').classList.toggle('on', h3);
}

/* ---------- 見た目の整え：「区分：項目」の行と [[リンク]] ---------- */
const KV_RE = /^(\s*)([^：:、，,\s][^：:、，,]{0,9})([：:])/;
function decorateBlock(el) {
  if (!el || el.classList?.contains('imgrow') || /^(H2|H3|UL|OL)$/.test(el.tagName)) return;
  // [[記事名]] をリンクにする
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const texts = []; while (walker.nextNode()) texts.push(walker.currentNode);
  texts.forEach(tn => {
    if (tn.parentNode.closest?.('.wl') || !tn.nodeValue.includes('[[')) return;
    const parts = tn.nodeValue.split(/(\[\[[^\[\]]+\]\])/);
    if (parts.length < 2) return;
    const frag = document.createDocumentFragment();
    parts.forEach(p => {
      const m = p.match(/^\[\[([^\[\]]+)\]\]$/);
      if (m) frag.append(makeLink(m[1].trim()));
      else if (p) frag.append(document.createTextNode(p));
    });
    tn.replaceWith(frag);
  });
  // 区分名をそろえる
  const lb = el.querySelector(':scope > .lb');
  const first = el.firstChild;
  if (lb) {
    if (!/^[^：:、，,]{1,10}[：:]$/.test(lb.textContent)) { lb.replaceWith(...lb.childNodes); el.classList.remove('kv'); el.normalize(); }
    else el.classList.add('kv');
    return;
  }
  if (first && first.nodeType === 3) {
    const m = first.nodeValue.match(KV_RE);
    if (m && first.nodeValue.length > m[0].length) {
      const span = document.createElement('span'); span.className = 'lb';
      span.textContent = m[2] + m[3];
      first.nodeValue = first.nodeValue.slice(m[0].length).replace(/^\s+/, '');
      el.insertBefore(span, first);
      el.classList.add('kv');
      return;
    }
  }
  el.classList.remove('kv');
}
function makeLink(name) {
  const a = document.createElement('a');
  a.className = 'wl'; a.contentEditable = 'false'; a.dataset.t = name; a.textContent = name;
  const exists = realDocs().some(x => norm(x.title) === norm(name) || x.aliases.split(/[、,，]/).some(s => s.trim() && norm(s) === norm(name)));
  if (!exists) a.classList.add('missing');
  return a;
}
function decorateAll() { lineBlocks(editor).forEach(decorateBlock); }

/* ---------- 見出しの目次 ---------- */
let tocTimer = null;
const tocSoon = () => { clearTimeout(tocTimer); tocTimer = setTimeout(buildToc, 400); };
function buildToc() {
  const hs = $$(':scope > h2, :scope > h3', editor).filter(h => h.textContent.trim());
  $('#toc').innerHTML = hs.map((h, i) => `<button class="${h.tagName.toLowerCase()}" data-i="${i}">${esc(h.textContent.trim())}</button>`).join('');
  $('#toc').classList.toggle('has', hs.length > 0);
  const top = hs.some(h => h.tagName === 'H2') ? hs.filter(h => h.tagName === 'H2') : hs;
  $('#chips').innerHTML = top.map(h => `<button data-i="${hs.indexOf(h)}">${esc(h.textContent.trim())}</button>`).join('');
  $('#chips').classList.toggle('has', top.length > 1);
  markToc();
}
function jumpHeading(i) {
  const hs = $$(':scope > h2, :scope > h3', editor).filter(h => h.textContent.trim());
  const h = hs[i]; if (!h) return;
  $('#scroller').scrollTo({ top: Math.max(0, h.offsetTop - 6), behavior: 'smooth' });
}
$('#toc').addEventListener('click', e => { const b = e.target.closest('button'); if (b) jumpHeading(+b.dataset.i); });
$('#chips').addEventListener('click', e => { const b = e.target.closest('button'); if (b) jumpHeading(+b.dataset.i); });
function markToc() {
  const hs = $$(':scope > h2, :scope > h3', editor).filter(h => h.textContent.trim());
  const y = $('#scroller').scrollTop + 20;
  let on = -1; hs.forEach((h, i) => { if (h.offsetTop <= y) on = i; });
  $$('#toc button').forEach(b => b.classList.toggle('on', +b.dataset.i === on));
  let onTop = -1; hs.forEach((h, i) => { if (h.offsetTop <= y && (h.tagName === 'H2' || !hs.some(x => x.tagName === 'H2'))) onTop = i; });
  $$('#chips button').forEach(b => b.classList.toggle('on', +b.dataset.i === onTop));
}
$('#scroller').addEventListener('scroll', () => requestAnimationFrame(markToc), { passive: true });
new ResizeObserver(() => document.body.classList.toggle('toc-side', $('#main').clientWidth >= 820)).observe($('#main'));

/* ---------- save ---------- */
let saveTimer = null, edited = false;
function touch() {
  if (!cur) return;
  cur.updatedAt = Date.now();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, 400);
  scheduleSync();
}
async function flushSave() {
  clearTimeout(saveTimer); saveTimer = null;
  if (!cur) return;
  if (edited) { captureEditor(); edited = false; }
  await DB.put('docs', cur);
}

/* =========================================================
   検査項目の並べ替え（区分ごとに組み直す。名前は書いたまま）
   ========================================================= */
function sortSection() {
  if (!cur || !curTab()) return;
  restoreSel();
  const sel = getSelection();
  const at = sel.rangeCount && editor.contains(sel.anchorNode) ? topBlock(sel.anchorNode) : null;
  const tops = [...editor.children];
  // カーソルのある見出しの範囲（次の見出しまで）。見出しがなければタブ全体
  const isH = el => /^H[23]$/.test(el.tagName);
  let start = 0, end = tops.length;
  if (at) {
    const i = tops.indexOf(at);
    for (let k = i; k >= 0; k--) if (isH(tops[k])) { start = k + 1; break; }
    for (let k = start; k < tops.length; k++) if (isH(tops[k])) { end = k; break; }
  }
  const userText = labUserText();
  const labLines = [];
  for (let k = start; k < end; k++) {
    const el = tops[k];
    if (el.classList.contains('imgrow')) continue;
    const lines = /^(UL|OL)$/.test(el.tagName) ? [...el.children] : [el];
    lines.forEach(l => { const tx = l.textContent.trim(); if (tx && isLabLine(tx, userText)) labLines.push(l); });
  }
  if (!labLines.length) { toast(at ? 'この見出しの中に、並べ替える検査項目が見つかりませんでした' : '並べ替えたい見出しの中にカーソルを置いてください', 2600); return; }
  const items = [];
  labLines.forEach(l => items.push(...splitLabLine(l.textContent).items));
  const { groups, unknownCount } = sortLabItems(items, userText);
  const firstTop = topBlock(labLines[0]);
  const frag = document.createDocumentFragment();
  groups.forEach(g => { const d = document.createElement('div'); d.textContent = `${g.cat}：${g.items.join('、')}`; frag.append(d); });
  const newLines = [...frag.childNodes];
  editor.insertBefore(frag, firstTop);
  labLines.forEach(l => { const p = l.parentNode; l.remove(); if (/^(UL|OL)$/.test(p.tagName) && !p.children.length) p.remove(); });
  newLines.forEach(decorateBlock);
  edited = true; touch(); buildToc();
  toast(unknownCount ? `並べ替えました（辞書にない ${unknownCount} 項目は「その他」へ）` : '並べ替えました', 2600);
}

/* =========================================================
   画像（本文の中に、小さく横並び）
   ========================================================= */
function revokeUrl(id) { const u = urlCache.get(id); if (u) { URL.revokeObjectURL(u); urlCache.delete(id); } }
async function imgUrl(id) {
  if (urlCache.has(id)) return urlCache.get(id);
  const rec = await DB.get('blobs', id);
  if (!rec) return '';
  const u = URL.createObjectURL(rec.blob); urlCache.set(id, u); return u;
}
function thumbHtml(id) {
  const cap = cur?.images[id]?.caption || '';
  return `<button class="thumb" data-id="${id}" tabindex="-1"><span class="ph">同期待ち</span><span class="cp">${esc(cap)}</span></button>`;
}
async function hydrateRow(row) {
  const ids = (row.dataset.ids || '').split(/\s+/).filter(Boolean);
  row.contentEditable = 'false';
  row.innerHTML = ids.map(thumbHtml).join('');
  for (const th of $$('.thumb', row)) {
    const u = await imgUrl(th.dataset.id);
    if (u) { const ph = $('.ph', th); ph.textContent = ''; const im = new Image(); im.alt = ''; im.src = u; ph.append(im); }
  }
}
function hydrateImages() { $$('.imgrow', editor).forEach(hydrateRow); }

function loadImg(blob) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(blob), i = new Image();
    i.onload = () => { URL.revokeObjectURL(u); res(i); };
    i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('画像を読み込めませんでした')); };
    i.src = u;
  });
}
function canvasFrom(img, max) {
  const w0 = img.naturalWidth || img.width, h0 = img.naturalHeight || img.height;
  const s = Math.min(1, max / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.round(w0 * s); c.height = Math.round(h0 * s);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
const toBlob = (c, q = 0.85) => new Promise(r => c.toBlob(r, 'image/jpeg', q));

async function addImages(files) {
  const imgs = files.filter(f => f.type.startsWith('image/') || /\.(heic|jpe?g|png|gif|webp)$/i.test(f.name || ''));
  if (!imgs.length || !cur || !curTab()) return;
  const ids = [];
  for (const f of imgs) {
    try {
      const blob = await toBlob(canvasFrom(await loadImg(f), 2000));
      const id = uid();
      await DB.put('blobs', { id, blob });
      cur.images[id] = { caption: '', type: 'image/jpeg', createdAt: Date.now() };
      ids.push(id);
    } catch (err) { toast(err.message); }
  }
  if (!ids.length) return;
  // カーソルの位置に画像の列を作る。すぐ上が画像の列なら、そこに足す
  const at = savedRange && editor.contains(savedRange.startContainer) ? topBlock(savedRange.startContainer) : null;
  let row = null;
  if (at?.classList.contains('imgrow')) row = at;
  else if (at && !at.textContent.trim() && at.previousElementSibling?.classList.contains('imgrow')) row = at.previousElementSibling;
  if (row) row.dataset.ids = [...row.dataset.ids.split(/\s+/).filter(Boolean), ...ids].join(' ');
  else {
    row = document.createElement('div'); row.className = 'imgrow'; row.dataset.ids = ids.join(' ');
    if (at && at.textContent.trim()) { at.after(row); if (!row.nextElementSibling) { const d = document.createElement('div'); d.innerHTML = '<br>'; row.after(d); } }
    else if (at) at.before(row);
    else { editor.append(row); const d = document.createElement('div'); d.innerHTML = '<br>'; editor.append(d); }
  }
  await hydrateRow(row);
  edited = true; touch();
  toast(`${ids.length}枚貼りました`);
}

/* viewer with pinch zoom */
let vRow = null, vIds = [], vIdx = 0;
const vz = { s: 1, x: 0, y: 0, ptrs: new Map(), start: null, lastTap: 0 };
async function openViewer(row, i) {
  vRow = row; vIds = row.dataset.ids.split(/\s+/).filter(Boolean); vIdx = Math.max(0, i);
  $('#viewer').hidden = false;
  await showViewerImage();
}
async function showViewerImage() {
  const id = vIds[vIdx]; if (!id) return closeViewer();
  resetZoom();
  $('#vImg').src = await imgUrl(id);
  $('#vCap').value = cur?.images[id]?.caption || '';
  $('#vCount').textContent = vIds.length > 1 ? `${vIdx + 1} / ${vIds.length}` : '';
  $('#vPrev').hidden = vIdx === 0;
  $('#vNext').hidden = vIdx >= vIds.length - 1;
}
function closeViewer() { saveCaption(); $('#viewer').hidden = true; $('#vImg').removeAttribute('src'); }
function stepViewer(d) { saveCaption(); const n = vIdx + d; if (n >= 0 && n < vIds.length) { vIdx = n; showViewerImage(); } }
function saveCaption() {
  const id = vIds[vIdx]; if (!id || !cur?.images[id]) return;
  const v = $('#vCap').value.trim();
  if (v === (cur.images[id].caption || '')) return;
  cur.images[id].caption = v;
  $$(`.thumb[data-id="${id}"] .cp`, editor).forEach(el => { el.textContent = v; });
  touch(); searchCache.delete(cur.id);
}
$('#vClose').addEventListener('click', closeViewer);
$('#vPrev').addEventListener('click', () => stepViewer(-1));
$('#vNext').addEventListener('click', () => stepViewer(1));
$('#vCap').addEventListener('change', saveCaption);
$('#vCap').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('#vCap').blur(); } });
$('#vDelete').addEventListener('click', async () => {
  const id = vIds[vIdx]; if (!id || !confirm('この画像を削除しますか？')) return;
  vIds = vIds.filter(x => x !== id);
  if (vRow?.isConnected) { if (vIds.length) { vRow.dataset.ids = vIds.join(' '); await hydrateRow(vRow); } else vRow.remove(); }
  delete cur.images[id]; await DB.del('blobs', id); revokeUrl(id);
  edited = true; touch();
  if (!vIds.length) { $('#vCap').value = ''; closeViewer(); } else { vIdx = Math.min(vIdx, vIds.length - 1); showViewerImage(); }
});
function resetZoom() { vz.s = 1; vz.x = 0; vz.y = 0; applyZoom(); }
function applyZoom() { $('#vImg').style.transform = `translate(${vz.x}px, ${vz.y}px) scale(${vz.s})`; }
const stage = $('#vStage');
const mid = () => { const p = [...vz.ptrs.values()]; return { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2, d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) }; };
stage.addEventListener('pointerdown', e => {
  stage.setPointerCapture(e.pointerId);
  vz.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  vz.start = { s: vz.s, x: vz.x, y: vz.y, px: e.clientX, py: e.clientY, m: vz.ptrs.size === 2 ? mid() : null, moved: false };
});
stage.addEventListener('pointermove', e => {
  if (!vz.ptrs.has(e.pointerId)) return;
  vz.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const st = vz.start; if (!st) return;
  if (vz.ptrs.size === 2 && st.m) {
    const m = mid();
    vz.s = clamp(st.s * m.d / st.m.d, 1, 6);
    vz.x = st.x + (m.x - st.m.x); vz.y = st.y + (m.y - st.m.y);
    st.moved = true; applyZoom();
  } else if (vz.ptrs.size === 1) {
    const dx = e.clientX - st.px, dy = e.clientY - st.py;
    if (Math.abs(dx) + Math.abs(dy) > 6) st.moved = true;
    if (vz.s > 1) { vz.x = st.x + dx; vz.y = st.y + dy; applyZoom(); }
  }
});
const endPtr = e => {
  const st = vz.start;
  vz.ptrs.delete(e.pointerId);
  if (vz.s <= 1.02) { vz.s = 1; vz.x = 0; vz.y = 0; applyZoom(); }
  if (st && vz.ptrs.size === 0) {
    const dx = e.clientX - st.px;
    if (st.s === 1 && vz.s === 1 && !st.m && Math.abs(dx) > 60) stepViewer(dx < 0 ? 1 : -1);
    else if (!st.moved && e.type === 'pointerup') {
      const now = Date.now();
      if (now - vz.lastTap < 300) { if (vz.s > 1) resetZoom(); else { vz.s = 2.5; applyZoom(); } vz.lastTap = 0; } else vz.lastTap = now;
    }
  }
  if (vz.ptrs.size === 1) { const p = [...vz.ptrs.values()][0]; vz.start = { s: vz.s, x: vz.x, y: vz.y, px: p.x, py: p.y, m: null, moved: true }; }
};
stage.addEventListener('pointerup', endPtr);
stage.addEventListener('pointercancel', endPtr);
stage.addEventListener('wheel', e => {
  e.preventDefault();
  if (e.ctrlKey) { vz.s = clamp(vz.s * Math.exp(-e.deltaY / 100), 1, 6); }
  else if (vz.s > 1) { vz.x -= e.deltaX; vz.y -= e.deltaY; }
  if (vz.s <= 1.02) { vz.s = 1; vz.x = 0; vz.y = 0; }
  applyZoom();
}, { passive: false });

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (!$('#menu').hidden) { $('#menu').hidden = true; return; }
    if (!$('#viewer').hidden) { closeViewer(); return; }
  }
  if (!$('#viewer').hidden && document.activeElement !== $('#vCap')) {
    if (e.key === 'ArrowLeft') stepViewer(-1);
    if (e.key === 'ArrowRight') stepViewer(1);
  }
});

/* =========================================================
   Modal / toast
   ========================================================= */
let modalUrl = null;
function openModal(html, cls = '') {
  const c = $('#modalCard');
  if (modalUrl) { URL.revokeObjectURL(modalUrl); modalUrl = null; }
  c.className = `modal-card ${cls}`; c.innerHTML = html; applyIcons(c); $('#modal').hidden = false; return c;
}
function closeModal() { $('#modal').hidden = true; $('#modalCard').innerHTML = ''; $('#modalCard').className = 'modal-card'; if (modalUrl) { URL.revokeObjectURL(modalUrl); modalUrl = null; } }
let toastTimer = null;
function toast(msg, ms = 2200) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms); }

/* =========================================================
   写真から検査項目を読み取る（Gemini）
   ========================================================= */
const SCAN_PROMPT = `画像は電子カルテの検査結果画面、または検査オーダー画面です。写っている検査項目の「名前」だけを書き出してください。

ルール:
- 数値・単位・H/Lなどの判定・基準値・コメントは書かない
- 画面上の区分（例：血液、静脈血、血清、尿、新鮮尿、生化学など）ごとに1行にまとめ、「区分：項目、項目、項目」の形で書く。区分が見当たらない項目は「項目、項目」の形で1行に書く
- 項目名は、臨床でよく使う略称があれば略称で書く（例：ナトリウム→Na、カリウム→K、クロール→Cl、カルシウム→Ca、無機リン→IP、マグネシウム→Mg、総蛋白→TP、アルブミン→Alb、尿素窒素→BUN、クレアチニン→Cre、尿酸→UA、総ビリルビン→t-Bil、直接ビリルビン→D-Bil、アミラーゼ→AMY、フィブリノゲン→FBG、Dダイマー→D-dimer、アンチトロンビンIII→AT-III、血糖→Glu、白血球→WBC、赤血球→RBC、ヘモグロビン→Hb、血小板→Plt）。よく使う略称がない項目は画面の表記のまま書く
- 「(IF)」「(IFCC)」「(JSCC)」など、測定法・規格の付記は書かない（例：ALP(IF)→ALP、LD(IF)→LD）
- 文字認識の誤りは医学的な文脈から直す（例: HbAlc→HbA1c、0とO・1とlの取り違え）
- 患者の氏名・ID・生年月日、利用者名・担当医名・依頼医名、端末名、日付・時刻、オーダー番号、診療科・病棟、画面タイトル、目的分類、ボタンやメニューなど、検査項目以外は一切書かない
- 出力は上の形式の行だけ。前置き、説明、記号の装飾、コードブロックは付けない`;

function startScan() {
  if (!cur || !curTab()) return;
  if (!S.geminiKey) { toast('設定で Gemini APIキーを入力してください', 3000); openSettings(); return; }
  if (matchMedia('(pointer: coarse)').matches && navigator.mediaDevices?.getUserMedia) { openCamera(); return; }
  showMenu($('#btnScan'), [['file', 'photo-plus', '写真を選ぶ'], ['clip', 'clipboard', 'クリップボードの画像']], act => {
    if (act === 'file') $('#scanInput').click();
    if (act === 'clip') scanFromClipboard();
  });
}
/* クリップボードの画像を読む（Safari では「ペースト」の確認が出る） */
async function scanFromClipboard() {
  let blob = null;
  try {
    const items = await navigator.clipboard.read();
    for (const it of items) {
      const type = it.types.find(t => t.startsWith('image/'));
      if (type) { blob = await it.getType(type); break; }
    }
  } catch (err) {
    if (err.name === 'NotAllowedError') { toast('クリップボードを読めませんでした'); return; }
  }
  if (!blob) { toast('クリップボードに画像がありません'); return; }
  try { await openCrop(await loadImg(blob)); } catch (err) { toast(err.message); }
}
$('#scanInput').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try { await openCrop(await loadImg(f)); } catch (err) { toast(err.message); }
});

/* アプリ内カメラ：映像の1コマを切り出すので、標準カメラのシャッター音が鳴らない */
async function openCamera() {
  const cam = document.createElement('div');
  cam.id = 'cam';
  cam.innerHTML = `
    <video id="camVideo" playsinline muted autoplay></video>
    <div class="cam-msg" id="camMsg">カメラを起動中…</div>
    <div class="cam-bar">
      <div class="cam-side cam-col"><button data-act="pick">写真から選ぶ</button><button data-act="clip">クリップボード</button></div>
      <button class="cam-shutter" data-act="shot" aria-label="撮影"></button>
      <button class="cam-side" data-act="close">キャンセル</button>
    </div>`;
  document.body.append(cam);
  const video = $('#camVideo', cam);
  let stream = null;
  const close = () => { stream?.getTracks().forEach(t => t.stop()); cam.remove(); };
  cam.addEventListener('click', async e => {
    const a = e.target.closest('button')?.dataset.act; if (!a) return;
    if (a === 'close') close();
    if (a === 'pick') { close(); $('#scanInput').click(); }
    if (a === 'clip') { const p = scanFromClipboard(); close(); await p; }
    if (a === 'shot') {
      if (!video.videoWidth) return;
      const c = document.createElement('canvas');
      c.width = video.videoWidth; c.height = video.videoHeight;
      c.getContext('2d').drawImage(video, 0, 0);
      close();
      try { await openCrop(c); } catch (err) { toast(err.message); }
    }
  });
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } } });
    if (!cam.isConnected) { stream.getTracks().forEach(t => t.stop()); return; }
    video.srcObject = stream;
    await video.play().catch(() => {});
    $('#camMsg', cam).hidden = true;
  } catch (err) {
    $('#camMsg', cam).textContent = err.name === 'NotAllowedError'
      ? 'カメラの使用が許可されていません。設定アプリ →「Safari」→「カメラ」で許可するか、「写真から選ぶ」を使ってください。'
      : 'カメラを起動できませんでした。「写真から選ぶ」を使ってください。';
  }
}

/* 切り抜き：枠の中だけを送る（氏名・IDの部分は枠の外に） */
async function openCrop(img) {
  const full = canvasFrom(img, 2400);
  const FW = full.width, FH = full.height;
  const card = openModal(`
    <h3>検査項目を読み取る</h3>
    <p class="crop-hint">氏名・IDなどが枠の外になるように、検査項目の部分を指でなぞって囲みます。枠は角や辺で大きさを変えられます。</p>
    <div class="crop-wrap"><canvas id="cropCv"></canvas></div>
    <div class="actions"><button class="secondary" data-act="cancel">キャンセル</button><button class="primary" data-act="send">読み取る</button></div>`, 'crop');
  const cv = $('#cropCv', card), ctx = cv.getContext('2d');
  const wrap = cv.parentElement;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const VW = Math.max(200, wrap.clientWidth), VH = Math.max(260, Math.min(innerHeight - 300, 900));
  cv.style.width = VW + 'px'; cv.style.height = VH + 'px';
  cv.width = Math.round(VW * dpr); cv.height = Math.round(VH * dpr);
  const fitZ = Math.min(VW / FW, VH / FH);
  let z, ox, oy;
  const fit = () => { z = fitZ; ox = (VW - FW * z) / 2; oy = (VH - FH * z) / 2; };
  fit();
  const clampView = () => {
    z = Math.max(fitZ, Math.min(fitZ * 10, z));
    const w = FW * z, h = FH * z;
    ox = w <= VW ? (VW - w) / 2 : Math.min(0, Math.max(VW - w, ox));
    oy = h <= VH ? (VH - h) / 2 : Math.min(0, Math.max(VH - h, oy));
  };
  const toImg = p => ({ x: (p.x - ox) / z, y: (p.y - oy) / z });
  const clampPt = p => ({ x: Math.max(0, Math.min(FW, p.x)), y: Math.max(0, Math.min(FH, p.y)) });
  const normR = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
  let crop = null, drag = null;
  const draw = () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#111'; ctx.fillRect(0, 0, VW, VH);
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * ox, dpr * oy);
    ctx.drawImage(full, 0, 0);
    const r = crop;
    if (r) {
      ctx.fillStyle = 'rgba(0,0,0,.6)';
      ctx.fillRect(0, 0, FW, r.y); ctx.fillRect(0, r.y + r.h, FW, FH - r.y - r.h);
      ctx.fillRect(0, r.y, r.x, r.h); ctx.fillRect(r.x + r.w, r.y, FW - r.x - r.w, r.h);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const x = r.x * z + ox, y = r.y * z + oy, w = r.w * z, h = r.h * z;
      ctx.strokeStyle = '#2fc7a5'; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
      ctx.lineWidth = 5; const L = Math.min(22, w / 3, h / 3);
      [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]].forEach(([px, py, sx, sy]) => {
        ctx.beginPath(); ctx.moveTo(px + sx * L, py); ctx.lineTo(px, py); ctx.lineTo(px, py + sy * L); ctx.stroke();
      });
    }
  };
  draw();
  const hit = s => {
    if (!crop) return 'new';
    const t = 26, x = crop.x * z + ox, y = crop.y * z + oy, w = crop.w * z, h = crop.h * z;
    const inX = s.x > x - t && s.x < x + w + t, inY = s.y > y - t && s.y < y + h + t;
    let k = '';
    if (inX && Math.abs(s.y - y) < t) k += 'n'; else if (inX && Math.abs(s.y - (y + h)) < t) k += 's';
    if (inY && Math.abs(s.x - x) < t) k += 'w'; else if (inY && Math.abs(s.x - (x + w)) < t) k += 'e';
    if (k) return k;
    if (s.x > x && s.x < x + w && s.y > y && s.y < y + h) return 'move';
    return 'new';
  };
  const pts = new Map();
  let pinch = null;
  const scr = e => { const b = cv.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  const pinchInfo = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }; };
  cv.addEventListener('pointerdown', e => {
    e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch {}
    pts.set(e.pointerId, scr(e));
    if (pts.size === 2) {
      if (drag && drag.start !== undefined) crop = drag.start;
      drag = null;
      const { d, m } = pinchInfo();
      pinch = { d0: d, z0: z, anchor: toImg(m) }; draw(); return;
    }
    if (pts.size > 2) return;
    const s = scr(e), p = clampPt(toImg(s));
    drag = { kind: hit(s), o: p, start: crop ? { ...crop } : null };
  });
  cv.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) {
      if (e.pointerType === 'mouse') { const k = hit(scr(e)); cv.style.cursor = k === 'move' ? 'move' : k === 'new' ? 'crosshair' : k + '-resize'; }
      return;
    }
    pts.set(e.pointerId, scr(e));
    if (pinch && pts.size >= 2) {
      const { d, m } = pinchInfo();
      z = Math.max(fitZ, Math.min(fitZ * 10, pinch.z0 * d / pinch.d0));
      ox = m.x - pinch.anchor.x * z; oy = m.y - pinch.anchor.y * z;
      clampView(); draw(); return;
    }
    if (!drag) return;
    const p = clampPt(toImg(scr(e)));
    if (drag.kind === 'new') { const r = normR(drag.o, p); if (r.w * z > 12 && r.h * z > 12) { crop = r; drag.drew = true; } }
    else {
      const s0 = drag.start, dx = p.x - drag.o.x, dy = p.y - drag.o.y, MIN = 20 / z;
      if (drag.kind === 'move') crop = { ...s0, x: Math.max(0, Math.min(FW - s0.w, s0.x + dx)), y: Math.max(0, Math.min(FH - s0.h, s0.y + dy)) };
      else {
        let l = s0.x, t = s0.y, r = s0.x + s0.w, b = s0.y + s0.h;
        if (drag.kind.includes('w')) l = Math.min(r - MIN, Math.max(0, l + dx));
        if (drag.kind.includes('e')) r = Math.max(l + MIN, Math.min(FW, r + dx));
        if (drag.kind.includes('n')) t = Math.min(b - MIN, Math.max(0, t + dy));
        if (drag.kind.includes('s')) b = Math.max(t + MIN, Math.min(FH, b + dy));
        crop = { x: l, y: t, w: r - l, h: b - t };
      }
    }
    draw();
  });
  const up = e => {
    pts.delete(e.pointerId);
    if (pinch) { if (pts.size < 2) pinch = null; return; }
    if (!drag) return;
    if (drag.kind === 'new' && !drag.drew && drag.start) crop = null;   // 枠の外をタップで解除
    drag = null; draw();
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    const s = scr(e);
    if (e.ctrlKey) { const a = toImg(s); z = Math.max(fitZ, Math.min(fitZ * 10, z * Math.exp(-e.deltaY / 100))); ox = s.x - a.x * z; oy = s.y - a.y * z; }
    else { ox -= e.deltaX; oy -= e.deltaY; }
    clampView(); draw();
  }, { passive: false });
  ['gesturestart', 'gesturechange'].forEach(t => cv.addEventListener(t, e => e.preventDefault()));
  card.addEventListener('click', async e => {
    const a = e.target.closest('button')?.dataset.act; if (!a) return;
    if (a === 'cancel') closeModal();
    if (a === 'send') {
      let out = full;
      if (crop && crop.w > 4 && crop.h > 4) {
        out = document.createElement('canvas'); out.width = Math.round(crop.w); out.height = Math.round(crop.h);
        out.getContext('2d').drawImage(full, crop.x, crop.y, crop.w, crop.h, 0, 0, out.width, out.height);
      }
      runScan(await toBlob(canvasFrom(out, 1600), 0.85));
    }
  });
}

async function runScan(blob) {
  const card = openModal(`<h3>検査項目を読み取る</h3><div class="spinner">読み取っています… <span id="ocrSec"></span></div>`);
  const t0 = Date.now();
  const tick = setInterval(() => { const el = $('#ocrSec', card); if (el) el.textContent = `${Math.floor((Date.now() - t0) / 1000)}秒`; }, 500);
  try {
    const text = await gemini(blob, SCAN_PROMPT, s => { const sp = $('.spinner', card); if (sp && sp.firstChild) sp.firstChild.textContent = `${s} `; });
    clearInterval(tick);
    showScanResult(cleanScan(text), blob);
  } catch (err) {
    clearInterval(tick);
    card.innerHTML = `<h3>検査項目を読み取る</h3><div class="err">${esc(err.message)}</div>
      <div class="actions"><button class="secondary" id="ocrClose">閉じる</button><button class="primary" id="ocrRetry">再試行</button></div>`;
    $('#ocrClose', card).onclick = closeModal;
    $('#ocrRetry', card).onclick = () => runScan(blob);
  }
}
/* 測定法の付記「(IF)」などを念のため取り除く */
function cleanScan(text) {
  return text.replace(/\s*[（(]\s*(IF|IFCC|JSCC|JSCC標準化対応法|IFCC準拠|IFCC対応)\s*[）)]/gi, '');
}
function showScanResult(text, blob) {
  const card = openModal(`
    <div class="ocr-head"><h3>読み取り結果</h3><span class="note">間違いがあれば直してから追加してください。</span></div>
    <div class="ocr-body">
      <div class="ocr-src"><img id="ocrImg" alt="読み取った画像"></div>
      <textarea id="ocrText" spellcheck="false"></textarea>
    </div>
    <div class="actions"><button class="secondary" id="ocrCancel">キャンセル</button><button class="primary" id="ocrInsert">追加</button></div>`, 'big');
  modalUrl = URL.createObjectURL(blob); $('#ocrImg', card).src = modalUrl;
  $('#ocrImg', card).onclick = () => $('.ocr-src', card).classList.toggle('zoom');
  $('#ocrText', card).value = text;
  $('#ocrCancel', card).onclick = closeModal;
  $('#ocrInsert', card).onclick = () => {
    const lines = $('#ocrText', card).value.split('\n').map(x => x.trim()).filter(Boolean);
    closeModal();
    insertLines(lines);
  };
}
function insertLines(lines) {
  if (!lines.length) return;
  const html = lines.map(l => `<div>${esc(l)}</div>`).join('');
  const at = savedRange && editor.contains(savedRange.startContainer) ? topBlock(savedRange.startContainer) : null;
  const box = document.createElement('div'); box.innerHTML = html;
  const nodes = [...box.childNodes];
  if (at && !at.textContent.trim() && !at.classList.contains('imgrow')) { at.replaceWith(...nodes); }
  else if (at) at.after(...nodes);
  else editor.append(...nodes);
  nodes.forEach(decorateBlock);
  // 続けて書けるように、すぐ下に空の行を用意してカーソルを置く
  const lastN = nodes[nodes.length - 1];
  let next = lastN.nextElementSibling;
  if (!next || next.tagName !== 'DIV' || next.classList.contains('imgrow') || next.textContent.trim()) {
    next = document.createElement('div'); next.innerHTML = '<br>'; lastN.after(next);
  }
  editor.focus({ preventScroll: true });
  const cr = document.createRange(); cr.setStart(next, 0); cr.collapse(true);
  const cs = getSelection(); cs.removeAllRanges(); cs.addRange(cr);
  lastBlock = next;
  edited = true; touch(); buildToc();
  nodes[0].scrollIntoView({ block: 'center', behavior: 'smooth' });
  nodes.forEach(n => n.classList.add('flash')); setTimeout(() => nodes.forEach(n => n.classList.remove('flash')), 1700);
  toast('追加しました');
}

async function blobToB64(blob) { return b64enc(new Uint8Array(await blob.arrayBuffer())); }
/* AIの「考える時間」を最小にして速くする。モデルの世代で指定方法が違うので、通る設定を順に試して覚えておく */
const THINK_OPTIONS = [{ thinkingBudget: 0 }, { thinkingLevel: 'minimal' }, { thinkingLevel: 'low' }, null];
/* 混雑(503など)の時は少し待って再試行し、それでもだめなら軽量モデルに切り替える */
const FALLBACK_MODEL = 'gemini-flash-lite-latest';
const RETRYABLE = s => s === 500 || s === 502 || s === 503 || s === 504;
async function gemini(blob, prompt, onStatus = () => {}) {
  const data = await blobToB64(blob);
  const main = (S.geminiModel || 'gemini-flash-latest').trim();
  const models = [...new Set([main, FALLBACK_MODEL])];
  let lastErr;
  for (const model of models) {
    if (model !== main) onStatus('混雑しているため、軽量モデルで読み取っています…');
    for (let attempt = 0; attempt < 3; attempt++) {
      try { return await geminiOnce(model, prompt, data); }
      catch (e) {
        lastErr = e;
        if (RETRYABLE(e.status) && attempt < 2) { onStatus('混雑しているため再試行しています…'); await sleep(1500 * (attempt + 1)); continue; }
        if (RETRYABLE(e.status) || e.status === 429) break;
        throw e;
      }
    }
  }
  throw lastErr;
}
async function geminiOnce(model, prompt, data) {
  let idx = S.geminiThink?.[model] ?? 0;
  let r, msg = '';
  for (; idx < THINK_OPTIONS.length; idx++) {
    const cfg = { temperature: 0, ...(THINK_OPTIONS[idx] ? { thinkingConfig: THINK_OPTIONS[idx] } : {}) };
    r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': S.geminiKey.normalize('NFKC').replace(/[^\x21-\x7e]/g, '') },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: 'image/jpeg', data } }] }], generationConfig: cfg }),
    });
    if (r.ok) break;
    msg = ''; try { msg = (await r.json()).error?.message || ''; } catch {}
    if (!(r.status === 400 && /think/i.test(msg))) break;
  }
  if (r.ok && (S.geminiThink?.[model] ?? -1) !== idx) { S.geminiThink = { ...(S.geminiThink || {}), [model]: idx }; saveSettings(); }
  if (!r.ok) {
    const err = m => Object.assign(new Error(m), { status: r.status });
    if (r.status === 429) throw err('利用上限に達しました。1〜2分おいて再試行してください。\n' + msg);
    if (RETRYABLE(r.status)) throw err('Googleのサーバーが混雑しています。少し待ってから「再試行」を押してください。');
    if (r.status === 400 || r.status === 403) throw err('APIキーまたはモデル名を確認してください。\n' + msg);
    if (r.status === 404) throw err(`モデル「${model}」が見つかりません。設定でモデル名を変更してください。\n` + msg);
    throw err(`読み取りに失敗しました（${r.status}）\n${msg}`);
  }
  const j = await r.json();
  const text = (j.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('').trim();
  if (!text) throw new Error('読み取れませんでした');
  return text.replace(/^```[a-z]*\n?|\n?```$/g, '');
}

/* =========================================================
   Crypto + GitHub sync
   ========================================================= */
const te = new TextEncoder(), td = new TextDecoder();
function b64enc(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
function b64dec(s) { const bin = atob(s.replace(/\s/g, '')); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
let cryptoKey = null;
async function deriveKey(pass, salt) {
  const base = await crypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function encrypt(u8) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cryptoKey, u8));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out;
}
async function decrypt(u8) { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8.slice(0, 12) }, cryptoKey, u8.slice(12))); }
const encJSON = async o => encrypt(te.encode(JSON.stringify(o)));
const decJSON = async u8 => JSON.parse(td.decode(await decrypt(u8)));

const GH = {
  url: p => `https://api.github.com/repos/${encodeURIComponent(S.ghOwner.trim())}/${encodeURIComponent(S.ghRepo.trim())}/contents/${p}`,
  headers: accept => ({ Authorization: `Bearer ${S.ghToken.normalize('NFKC').replace(/[^\x21-\x7e]/g, '')}`, Accept: accept || 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }),
  async err(r) {
    let m = ''; try { m = (await r.json()).message || ''; } catch {}
    const map = { 401: 'GitHubトークンが無効です', 403: 'GitHubトークンの権限が足りないか、利用制限中です', 404: 'リポジトリが見つかりません（名前とトークンの権限を確認）' };
    const e = new Error(map[r.status] ? `${map[r.status]}（${m}）` : `GitHub ${r.status} ${m}`); e.status = r.status; return e;
  },
  async getJSON(p) {
    const r = await fetch(`${GH.url(p)}?_=${Date.now()}`, { headers: GH.headers(), cache: 'no-store' });
    if (r.status === 404) return null;
    if (!r.ok) throw await GH.err(r);
    return r.json();
  },
  /* 暗号化したバイト列は base64 の「ASCII文字列」として保存する（バイナリのままだと読み出し時に壊れることがある） */
  async getRaw(p) {
    const r = await fetch(`${GH.url(p)}?_=${Date.now()}`, { headers: GH.headers('application/vnd.github.raw+json'), cache: 'no-store' });
    if (!r.ok) throw await GH.err(r);
    return unwrapText(new Uint8Array(await r.arrayBuffer()));
  },
  async put(p, u8, sha) {
    const r = await fetch(GH.url(p), { method: 'PUT', headers: { ...GH.headers(), 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'sync', content: b64enc(te.encode(b64enc(u8))), ...(sha ? { sha } : {}) }) });
    if (!r.ok) throw await GH.err(r);
    return (await r.json()).content.sha;
  },
  async putSafe(p, u8, sha) {
    try { return await GH.put(p, u8, sha); } catch (e) {
      if (e.status !== 409 && e.status !== 422) throw e;
      const meta = await GH.getJSON(p);
      return GH.put(p, u8, meta?.sha);
    }
  },
  async del(p, sha) {
    try {
      const r = await fetch(GH.url(p), { method: 'DELETE', headers: { ...GH.headers(), 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'sync', sha }) });
      if (!r.ok && r.status !== 404) throw await GH.err(r);
    } catch (e) { console.warn('delete failed', p, e); }
  },
};

const syncConfigured = () => !!(S.ghOwner.trim() && S.ghRepo.trim() && S.ghToken.trim() && S.passphrase);
let syncing = null, syncAgain = false, syncTimer = null, lastSyncAt = 0;
function scheduleSync(ms = 6000) { if (!syncConfigured()) return; clearTimeout(syncTimer); syncTimer = setTimeout(syncNow, ms); }
function setSync(state, msg = '') {
  const b = $('#syncBtn'); b.className = `sync ${state}`;
  const t = { off: '同期オフ（設定してください）', busy: '同期中…', ok: `同期済み ${new Date(lastSyncAt).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })}`, err: `同期エラー：${msg}` }[state];
  $('#syncText').textContent = t; b.title = t;
}
function syncNow() {
  if (!syncConfigured()) { setSync('off'); return Promise.resolve(); }
  if (syncing) { syncAgain = true; return syncing; }
  clearTimeout(syncTimer);
  syncing = (async () => {
    try {
      setSync('busy');
      await flushSave();
      await doSync();
      lastSyncAt = Date.now();
      setSync('ok');
    } catch (e) {
      console.error(e);
      const m = !navigator.onLine ? 'オフラインです'
        : e instanceof TypeError ? `通信できませんでした（${e.message}）。トークンを貼り直すか、通信環境を確認してください`
        : e.message;
      setSync('err', m);
    } finally {
      syncing = null;
      if (syncAgain) { syncAgain = false; setTimeout(syncNow, 300); }
    }
  })();
  return syncing;
}
/* 目録(manifest.enc) = base64("PJ01" + salt(16) + 暗号文) */
const MAGIC = te.encode('PJ01');
const passErr = () => new Error(`暗号化パスワードが他の端末と違います（この端末のパスワードは${S.passphrase.length}文字）`);
const oldFormatErr = () => new Error('同期データの形式が読めません。設定の「同期データを作り直す」を使ってください');
function unwrapText(u8) {
  const s = td.decode(u8).trim();
  if (!/^[A-Za-z0-9+/=\s]+$/.test(s)) throw oldFormatErr();
  return b64dec(s);
}
const keyCache = new Map();
async function useSalt(salt) {
  const k = `${b64enc(salt)}|${S.passphrase}`;
  if (!keyCache.has(k)) keyCache.set(k, await deriveKey(S.passphrase, salt));
  cryptoKey = keyCache.get(k);
}
const hasMagic = u8 => u8.length > 20 && MAGIC.every((b, i) => u8[i] === b);
const concatU8 = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let p = 0; a.forEach(x => { o.set(x, p); p += x.length; }); return o; };
async function getRawOrNull(p) { try { return await GH.getRaw(p); } catch (e) { if (e.status === 404) return null; throw e; } }

let curReplaced = false;
async function doSync() {
  const mf = await GH.getJSON('manifest.enc');
  let remote = { docs: {}, blobs: {}, deleted: {} }, mSha = null, salt;
  if (mf) {
    mSha = mf.sha;
    const raw = mf.content ? unwrapText(b64dec(mf.content)) : await GH.getRaw('manifest.enc');
    if (!hasMagic(raw)) throw oldFormatErr();
    salt = raw.slice(4, 20);
    await useSalt(salt);
    try { remote = await decJSON(raw.slice(20)); } catch { throw passErr(); }
    remote.docs ||= {}; remote.blobs ||= {}; remote.deleted ||= {};
  } else {
    salt = crypto.getRandomValues(new Uint8Array(16));
    await useSalt(salt);
  }
  let changed = !mf, localChanged = false;

  // 1) 削除の反映
  const deleted = await getDeleted();
  for (const [id, t] of Object.entries(deleted)) if (!remote.deleted[id]) { remote.deleted[id] = t; changed = true; }
  for (const [id, t] of Object.entries(remote.deleted)) if (!deleted[id]) deleted[id] = t;
  await setDeleted(deleted);
  for (const id of Object.keys(remote.deleted)) {
    if (docs.some(d => d.id === id)) { await removeDocLocal(id); if (cur?.id === id) cur = null; localChanged = true; }
    if (remote.docs[id]) { await GH.del(`d/${id}.enc`, remote.docs[id].sha); delete remote.docs[id]; changed = true; }
  }

  // 2) 記事
  for (const [id, info] of Object.entries(remote.docs)) {
    const ld = docs.find(d => d.id === id);
    if (!ld || info.u > ld.updatedAt) {
      const raw = await getRawOrNull(`d/${id}.enc`);
      if (!raw) { delete remote.docs[id]; changed = true; continue; }
      const data = normalizeDoc(await decJSON(raw));
      data.updatedAt = info.u;
      await DB.put('docs', data);
      docs = docs.filter(d => d.id !== id).concat(data);
      if (cur?.id === id) { cur = data; curReplaced = true; }
      localChanged = true;
    }
  }
  for (const ld of [...docs]) {
    const info = remote.docs[ld.id];
    if (!info || ld.updatedAt > info.u) {
      const snap = JSON.parse(JSON.stringify(ld));
      const sha = await GH.putSafe(`d/${ld.id}.enc`, await encJSON(snap), info?.sha);
      remote.docs[ld.id] = { u: snap.updatedAt, sha };
      changed = true;
    }
  }

  // 3) 画像
  const refd = new Map();
  docs.forEach(d => Object.entries(d.images || {}).forEach(([id, im]) => refd.set(id, im)));
  for (const [id, im] of refd) {
    const has = await DB.get('blobs', id);
    if (!has && remote.blobs[id]) {
      const raw = await getRawOrNull(`b/${id}.enc`);
      if (!raw) { delete remote.blobs[id]; changed = true; continue; }
      const u8 = await decrypt(raw);
      await DB.put('blobs', { id, blob: new Blob([u8], { type: im.type || 'image/jpeg' }) });
      localChanged = true;
    } else if (has && !remote.blobs[id]) {
      const u8 = new Uint8Array(await has.blob.arrayBuffer());
      remote.blobs[id] = { sha: await GH.putSafe(`b/${id}.enc`, await encrypt(u8)) };
      changed = true;
    }
  }
  for (const id of Object.keys(remote.blobs)) if (!refd.has(id)) { await GH.del(`b/${id}.enc`, remote.blobs[id].sha); delete remote.blobs[id]; changed = true; }

  // 4) 目録を更新
  if (changed) {
    try { await GH.put('manifest.enc', concatU8(MAGIC, salt, await encJSON(remote)), mSha); }
    catch (e) { if (e.status === 409 || e.status === 422) { syncAgain = true; return; } throw e; }
  }
  if (localChanged) refreshAfterSync();
}
function refreshAfterSync() {
  searchCache = new Map();
  if (!cur || !docs.some(d => d.id === cur.id)) {
    cur = docs.find(d => d.id === S.lastDoc && !isHidden(d)) || realDocs().sort(byTitle)[0] || null;
    curReplaced = true;
  }
  if (curReplaced) {
    curReplaced = false;
    const editing = document.activeElement === editor;
    if (cur && !cur.tabs.some(t => t.id === curTabId)) curTabId = cur.tabs[0]?.id || null;
    const y = $('#scroller').scrollTop;
    renderAll();
    $('#scroller').scrollTop = y;
    if (editing) toast('他の端末での変更を読み込みました');
  } else {
    renderList();
    if (cur) hydrateImages();
  }
}
$('#syncBtn').addEventListener('click', () => { if (!syncConfigured()) openSettings(); else syncNow(); });

/* =========================================================
   Settings
   ========================================================= */
$('#settingsBtn').addEventListener('click', openSettings);
function openSettings() {
  const card = openModal(`
    <h3>設定</h3>
    <h4>端末間の同期（GitHub・暗号化）</h4>
    <div class="note">記事と画像は、この端末の中で「暗号化パスワード」を使って暗号化してから、GitHubの<b>非公開リポジトリ</b>に保存します。<b>すべての端末で同じ設定を入力</b>してください。</div>
    <label class="fld">GitHubユーザー名<input id="sOwner" autocomplete="off" autocapitalize="off"></label>
    <label class="fld">データ用リポジトリ名（非公開）<input id="sRepo" autocomplete="off" autocapitalize="off" placeholder="disease-notes-data"></label>
    <label class="fld">GitHubアクセストークン<input id="sToken" type="text" class="secret" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="github_pat_..."></label>
    <div class="note"><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">トークンを作成</a>：Repository access で上のリポジトリだけを選び、Permissions の <b>Contents</b> を <b>Read and write</b> にします。</div>
    <label class="fld">暗号化パスワード<input id="sPass" type="text" class="secret" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true"></label>
    <label class="check"><input type="checkbox" id="sShow"> 入力内容を表示する<span id="sPassLen" style="margin-left:auto;color:var(--sub);font-size:12px"></span></label>
    <div class="note">忘れるとデータを復元できません。一度決めたら変更しないでください。</div>
    <h4>写真から検査項目を読み取る（Gemini）</h4>
    <label class="fld">Gemini APIキー<input id="sGemini" type="text" class="secret" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="AIza..."></label>
    <label class="fld">モデル名<input id="sModel" autocomplete="off" autocapitalize="off"></label>
    <h4>検査名の読み替え（並べ替え用）</h4>
    <div class="note">並べ替えで「その他」に入ってしまう名前を、1行に1つ「名前 = 既知の名前」の形で書きます。右側には区分名（血算・凝固・生化・脂質・糖代謝・心筋・内分泌・骨代謝・免疫・感染症・腫瘍マーカー・血液ガス・尿・培養）も書けます。</div>
    <textarea id="sLab" spellcheck="false" autocapitalize="off" placeholder="高感度HBs抗原 = HBs抗原&#10;NAG = 尿" style="min-height:120px"></textarea>
    <h4>バックアップ</h4>
    <div class="actions" style="justify-content:flex-start;margin-top:0">
      <button class="secondary" id="sExport">${ic('download')} 書き出し</button>
      <label class="secondary" style="cursor:pointer">${ic('upload')} 読み込み<input type="file" id="sImport" accept=".json,application/json" hidden></label>
    </div>
    <div class="err" id="sErr"></div>
    <div class="actions"><button class="secondary" id="sCancel">閉じる</button><button class="primary" id="sSave">保存</button></div>`);
  $('#sOwner', card).value = S.ghOwner; $('#sRepo', card).value = S.ghRepo; $('#sToken', card).value = S.ghToken;
  $('#sPass', card).value = S.passphrase; $('#sGemini', card).value = S.geminiKey; $('#sModel', card).value = S.geminiModel;
  $('#sLab', card).value = labUserText();
  $('#sShow', card).onchange = e => { $$('.secret', card).forEach(el => el.classList.toggle('shown', e.target.checked)); };
  const passLen = () => { const v = $('#sPass', card).value; $('#sPassLen', card).textContent = v ? `${v.length}文字` : ''; };
  $('#sPass', card).addEventListener('input', passLen); passLen();
  $('#sCancel', card).onclick = closeModal;
  $('#sSave', card).onclick = async () => {
    const clean = v => v.normalize('NFKC').replace(/[^\x21-\x7e]/g, '');
    S.ghOwner = clean($('#sOwner', card).value); S.ghRepo = clean($('#sRepo', card).value); S.ghToken = clean($('#sToken', card).value);
    S.passphrase = $('#sPass', card).value; S.geminiKey = clean($('#sGemini', card).value);
    S.geminiModel = $('#sModel', card).value.trim() || DEFAULTS.geminiModel;
    saveSettings(); cryptoKey = null;
    // 読み替えは同期する（記事と同じ仕組み）
    const labText = $('#sLab', card).value.trim();
    let lm = docs.find(d => d.id === LABMAP_ID);
    if ((lm?.text || '') !== labText) {
      if (!lm) { lm = { id: LABMAP_ID, title: '', aliases: '', tabs: [], images: {}, text: '', createdAt: Date.now(), updatedAt: 0 }; docs.push(lm); }
      lm.text = labText; lm.updatedAt = Date.now(); await DB.put('docs', lm);
    }
    if (!syncConfigured()) { closeModal(); setSync('off'); toast('保存しました'); return; }
    $('#sSave', card).textContent = '同期中…';
    await syncNow();
    if ($('#syncBtn').classList.contains('err')) {
      const msg = $('#syncText').textContent;
      $('#sErr', card).textContent = msg; $('#sSave', card).textContent = '保存';
      if (msg.includes('暗号化パスワード') && !$('#sReset', card)) {
        $('#sErr', card).insertAdjacentHTML('afterend', `<div class="warn" style="margin-top:10px">GitHub上の同期データが、別のパスワードで作られています。この端末のパスワードで<b>同期データを作り直す</b>ことができます（この端末の記事は残り、GitHub上にある他の端末からのデータは消えます）。
          <div class="actions" style="justify-content:flex-start"><button class="secondary danger-btn" id="sReset">同期データを作り直す</button></div></div>`);
        $('#sReset', card).onclick = async () => {
          if (!confirm('GitHub上の同期データを消して、この端末のパスワードで作り直します。')) return;
          $('#sReset', card).textContent = '作り直し中…';
          try { await resetRemote(); await syncNow(); } catch (e) { $('#sErr', card).textContent = e.message; return; }
          if ($('#syncBtn').classList.contains('err')) { $('#sErr', card).textContent = $('#syncText').textContent; $('#sReset', card).textContent = '同期データを作り直す'; }
          else { closeModal(); toast('同期データを作り直しました'); }
        };
      }
    } else { closeModal(); toast('保存しました'); }
  };
  $('#sExport', card).onclick = exportBackup;
  $('#sImport', card).onchange = async e => { const f = e.target.files[0]; if (f) await importBackup(f); };
}
async function resetRemote() {
  if (syncing) await syncing;
  const files = [];
  for (const dir of ['d', 'b']) { const list = await GH.getJSON(dir); if (Array.isArray(list)) list.forEach(f => files.push([f.path, f.sha])); }
  const f = await GH.getJSON('manifest.enc'); if (f) files.push(['manifest.enc', f.sha]);
  for (const [p, sha] of files) await GH.del(p, sha);
  await setDeleted({});
  cryptoKey = null;
}
async function exportBackup() {
  captureEditor(); await flushSave();
  const blobs = {};
  for (const d of docs) for (const id of Object.keys(d.images || {})) { const r = await DB.get('blobs', id); if (r) blobs[id] = await blobToB64(r.blob); }
  const data = JSON.stringify({ app: 'path-jisho', v: 1, exportedAt: Date.now(), docs, blobs });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  a.download = `pathjisho-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function importBackup(file) {
  try {
    const d = JSON.parse(await file.text());
    if (d.app !== 'path-jisho') throw new Error('このアプリのバックアップではありません');
    let n = 0;
    for (const raw of d.docs) {
      const doc = normalizeDoc(raw);
      const ex = docs.find(x => x.id === doc.id);
      if (ex && ex.updatedAt >= doc.updatedAt) continue;
      for (const id of Object.keys(doc.images)) if (d.blobs[id]) await DB.put('blobs', { id, blob: new Blob([b64dec(d.blobs[id])], { type: doc.images[id].type || 'image/jpeg' }) });
      doc.updatedAt = Date.now();
      await DB.put('docs', doc);
      docs = docs.filter(x => x.id !== doc.id).concat(doc); n++;
    }
    closeModal(); searchCache = new Map(); renderAll(); toast(`${n}件読み込みました`); scheduleSync(1000);
  } catch (e) { toast(`読み込めませんでした：${e.message}`, 4000); }
}

/* =========================================================
   Boot
   ========================================================= */
async function boot() {
  applyIcons();
  applyLayout();
  await DB.open();
  const backup = await DB.get('meta', 'settings');
  if (!localStorage.getItem('pj.settings') && backup) { Object.assign(S, backup); localStorage.setItem('pj.settings', JSON.stringify(S)); }
  else saveSettings();
  docs = (await DB.all('docs')).map(normalizeDoc);
  const first = docs.find(d => d.id === S.lastDoc && !isHidden(d)) || realDocs().sort(byTitle)[0];
  if (first) await openDoc(first.id); else renderAll();
  setSync(syncConfigured() ? 'ok' : 'off');
  if (syncConfigured()) { $('#syncText').textContent = '同期を確認中…'; syncNow(); }
  try { navigator.storage?.persist?.(); } catch {}
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { captureEditor(); flushSave().then(() => { if (syncConfigured() && (saveTimer || syncTimer)) syncNow(); }); }
  else if (syncConfigured() && Date.now() - lastSyncAt > 20000) syncNow();
});
window.addEventListener('online', () => { if (syncConfigured()) syncNow(); });
window.addEventListener('pagehide', () => { captureEditor(); if (cur) DB.put('docs', cur); });
setInterval(() => { if (syncConfigured() && document.visibilityState === 'visible' && !syncing && Date.now() - lastSyncAt > 90000) syncNow(); }, 30000);

boot();
