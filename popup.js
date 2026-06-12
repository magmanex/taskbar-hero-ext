// popup.js

const DEFAULT_COOLDOWN_MS = 14 * 60 * 1000;

const STAGE_DEFS = [
  { section: 'normal',    label: '1-1' },
  { section: 'normal',    label: '1-4' },
  { section: 'normal',    label: '1-8' },
  { section: 'normal',    label: '2-3' },
  { section: 'normal',    label: '2-8' },
  { section: 'nightmare', label: '1-1' },
  { section: 'nightmare', label: '1-9' },
  { section: 'nightmare', label: '3-5' },
  { section: 'hell',      label: '3-5' },
  { section: 'torment',   label: '1-3' },
];

const SECTION_META = {
  normal:    { label: 'Normal' },
  nightmare: { label: 'Nightmare' },
  hell:      { label: 'Hell' },
  torment:   { label: 'Torment' },
};

const SECTIONS = ['normal', 'nightmare', 'hell', 'torment'];

// All selectable stage labels for the dropdown (ch 1-3, lv 1-10)
const ALL_STAGE_OPTIONS = [];
for (let ch = 1; ch <= 3; ch++)
  for (let lv = 1; lv <= 10; lv++)
    ALL_STAGE_OPTIONS.push(`${ch}-${lv}`);

// ── App state (loaded from storage) ───────────────────────
let cooldownMs      = DEFAULT_COOLDOWN_MS;
let customStages    = []; // [{ section, label }]
let disabledSet     = new Set(); // Set of stage IDs that are hidden

// ── ID helpers ────────────────────────────────────────────
function stageId(section, label) { return `${section}||${label}`; }
function isDefault(section, label) {
  return STAGE_DEFS.some(s => s.section === section && s.label === label);
}

function getAllForSection(section) {
  return [
    ...STAGE_DEFS.filter(s => s.section === section),
    ...customStages.filter(s => s.section === section),
  ];
}

function getAvailableOptions(section) {
  const used = new Set(getAllForSection(section).map(s => s.label));
  return ALL_STAGE_OPTIONS.filter(o => !used.has(o));
}

// ── Storage persistence ────────────────────────────────────
async function saveCustomStages() {
  await chrome.storage.local.set({ customStages });
}
async function saveDisabled() {
  await chrome.storage.local.set({ disabledDefaults: [...disabledSet] });
}

// ── Build full UI ─────────────────────────────────────────
function buildUI() {
  const app = document.getElementById('app');
  app.innerHTML = '';

  SECTIONS.forEach((sec, idx) => {
    if (idx > 0) {
      const d = document.createElement('div');
      d.className = 'divider';
      app.appendChild(d);
    }

    const wrap = document.createElement('div');
    wrap.className = `section section-${sec}`;
    wrap.id = `section-${sec}`;

    const lbl = document.createElement('div');
    lbl.className = `section-label ${sec}`;
    lbl.textContent = SECTION_META[sec].label;
    wrap.appendChild(lbl);

    getAllForSection(sec).forEach(s => wrap.appendChild(buildStageRow(s.section, s.label)));
    wrap.appendChild(buildAddRow(sec));

    app.appendChild(wrap);
  });
}

// ── Build a single stage row ──────────────────────────────
function buildStageRow(section, label) {
  const id       = stageId(section, label);
  const isDef    = isDefault(section, label);
  const disabled = isDef && disabledSet.has(id);

  const row = document.createElement('div');
  row.className = 'stage-row' + (disabled ? ' disabled' : '');
  row.id = `row-${id}`;

  // Name
  const nameEl = document.createElement('span');
  nameEl.className = 'stage-name';
  nameEl.textContent = label;
  row.appendChild(nameEl);

  // Progress
  const pw = document.createElement('div');
  pw.className = 'progress-wrap';
  const pb = document.createElement('div');
  pb.className = 'progress-bar';
  pb.id = `bar-${id}`;
  pw.appendChild(pb);
  row.appendChild(pw);

  // Timer
  const timerEl = document.createElement('span');
  timerEl.className = 'timer-text';
  timerEl.id = `timer-${id}`;
  timerEl.textContent = '–';
  row.appendChild(timerEl);

  // Action button
  const actionBtn = document.createElement('button');
  actionBtn.className = 'action-btn';
  actionBtn.id = `btn-${id}`;
  actionBtn.textContent = '▶ เริ่ม';
  row.appendChild(actionBtn);

  // Control button
  const ctrlBtn = document.createElement('button');
  if (isDef) {
    ctrlBtn.className = disabled ? 'ctrl-btn toggle-show' : 'ctrl-btn toggle-hide';
    ctrlBtn.textContent = disabled ? '◎' : '–';
    ctrlBtn.title = disabled ? 'เปิดใช้งานด่านนี้' : 'ซ่อนด่านนี้';
    ctrlBtn.addEventListener('click', e => { e.stopPropagation(); toggleDefault(id, section, label); });
  } else {
    ctrlBtn.className = 'ctrl-btn delete-btn';
    ctrlBtn.textContent = '✕';
    ctrlBtn.title = 'ลบด่านนี้';
    ctrlBtn.addEventListener('click', e => { e.stopPropagation(); deleteCustomStage(section, label); });
  }
  row.appendChild(ctrlBtn);

  // Click to start/stop (skip when disabled)
  if (!disabled) {
    row.addEventListener('click', e => { if (e.target.tagName === 'BUTTON') return; handleClick(id, section, label); });
    actionBtn.addEventListener('click', () => handleClick(id, section, label));
  }

  return row;
}

// ── Build add-stage control for a section ─────────────────
function buildAddRow(section) {
  const row = document.createElement('div');
  row.className = 'add-row';
  row.id = `add-row-${section}`;

  const select = document.createElement('select');
  select.className = 'stage-select';
  select.id = `select-${section}`;
  refreshSelect(select, section);

  const addBtn = document.createElement('button');
  addBtn.className = 'add-btn';
  addBtn.textContent = '+ เพิ่มด่าน';
  addBtn.addEventListener('click', () => {
    if (select.value) addCustomStage(section, select.value);
  });

  row.appendChild(select);
  row.appendChild(addBtn);
  return row;
}

function refreshSelect(select, section) {
  select.innerHTML = '';
  const opts = getAvailableOptions(section);
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = opts.length ? 'เลือกด่าน...' : '(ครบทุกด่านแล้ว)';
  select.appendChild(placeholder);
  opts.forEach(o => {
    const opt = document.createElement('option');
    opt.value = o;
    opt.textContent = o;
    select.appendChild(opt);
  });
  select.disabled = opts.length === 0;
}

// ── Stage management ──────────────────────────────────────
async function toggleDefault(id, section, label) {
  if (disabledSet.has(id)) {
    disabledSet.delete(id);
  } else {
    disabledSet.add(id);
    // Stop any running timer when hiding
    await new Promise(r => chrome.runtime.sendMessage({ type: 'STOP', id }, r));
  }
  await saveDisabled();

  // Rebuild just this row
  const oldRow = document.getElementById(`row-${id}`);
  const newRow = buildStageRow(section, label);
  oldRow.replaceWith(newRow);

  // If just re-enabled, sync timer state from storage
  if (!disabledSet.has(id)) {
    const { stages = {} } = await chrome.storage.local.get('stages');
    applyStageData(id, stages[id]);
  }
}

async function addCustomStage(section, label) {
  customStages.push({ section, label });
  await saveCustomStages();

  const addRow = document.getElementById(`add-row-${section}`);
  const wrap   = document.getElementById(`section-${section}`);
  wrap.insertBefore(buildStageRow(section, label), addRow);

  const select = document.getElementById(`select-${section}`);
  if (select) refreshSelect(select, section);
}

async function deleteCustomStage(section, label) {
  const id = stageId(section, label);
  await new Promise(r => chrome.runtime.sendMessage({ type: 'STOP', id }, r));

  customStages = customStages.filter(s => !(s.section === section && s.label === label));
  await saveCustomStages();

  document.getElementById(`row-${id}`)?.remove();

  const select = document.getElementById(`select-${section}`);
  if (select) refreshSelect(select, section);
}

// ── Click: start / stop ───────────────────────────────────
function handleClick(id, section, label) {
  const row = document.getElementById(`row-${id}`);
  if (!row || row.classList.contains('disabled')) return;

  if (row.classList.contains('active')) {
    chrome.runtime.sendMessage({ type: 'STOP', id }, () => setRowIdle(id));
  } else {
    chrome.runtime.sendMessage({ type: 'START', id, section, stage: label, cooldownMs }, () => {
      const now = Date.now();
      setRowActive(id, now + cooldownMs, now);
    });
  }
}

// ── Row visual state helpers ──────────────────────────────
function setRowIdle(id) {
  const row = document.getElementById(`row-${id}`);
  if (!row) return;
  row.classList.remove('active', 'ready');
  document.getElementById(`timer-${id}`).textContent = '–';
  document.getElementById(`bar-${id}`).style.width = '0%';
  document.getElementById(`btn-${id}`).textContent = '▶ เริ่ม';
}

function setRowActive(id, endAt, startAt) {
  const row = document.getElementById(`row-${id}`);
  if (!row || row.classList.contains('disabled')) return;
  row.classList.remove('ready');
  row.classList.add('active');
  document.getElementById(`btn-${id}`).textContent = '⏹ หยุด';
  updateCountdown(id, endAt, startAt);
}

function setRowReady(id) {
  const row = document.getElementById(`row-${id}`);
  if (!row || row.classList.contains('disabled')) return;
  row.classList.remove('active');
  row.classList.add('ready');
  document.getElementById(`timer-${id}`).textContent = '✔ พร้อม!';
  document.getElementById(`bar-${id}`).style.width = '100%';
  document.getElementById(`btn-${id}`).textContent = '↺ รีเซ็ต';
}

// ── Countdown display ─────────────────────────────────────
function updateCountdown(id, endAt, startAt) {
  const rem  = Math.max(0, endAt - Date.now());
  const el   = document.getElementById(`timer-${id}`);
  const bar  = document.getElementById(`bar-${id}`);
  if (!el) return;

  if (rem <= 0) { setRowReady(id); return; }

  const secs = Math.ceil(rem / 1000);
  el.textContent = `${Math.floor(secs / 60).toString().padStart(2, '0')}:${(secs % 60).toString().padStart(2, '0')}`;

  const totalMs = startAt ? (endAt - startAt) : cooldownMs;
  const pct = Math.min(100, Math.max(0, ((totalMs - rem) / totalMs) * 100));
  bar.style.width = `${pct.toFixed(1)}%`;
}

// ── Apply stored stage data to DOM ────────────────────────
function applyStageData(id, data) {
  const now = Date.now();
  if (!data || data.status === 'idle') {
    setRowIdle(id);
  } else if (data.status === 'ready') {
    setRowReady(id);
  } else if (data.status === 'active') {
    if (data.endAt && data.endAt <= now) setRowReady(id);
    else setRowActive(id, data.endAt, data.startAt);
  }
}

// ── Sync all rows from storage ────────────────────────────
function getActiveStages() {
  return [
    ...STAGE_DEFS.filter(s => !disabledSet.has(stageId(s.section, s.label))),
    ...customStages,
  ];
}

async function refreshAll() {
  const { stages = {} } = await chrome.storage.local.get('stages');
  getActiveStages().forEach(s => applyStageData(stageId(s.section, s.label), stages[stageId(s.section, s.label)]));
}

// ── Tick loop: update countdown every 500ms ───────────────
function startTickLoop() {
  setInterval(async () => {
    const { stages = {} } = await chrome.storage.local.get('stages');
    const now = Date.now();
    getActiveStages().forEach(s => {
      const id  = stageId(s.section, s.label);
      const row = document.getElementById(`row-${id}`);
      if (!row?.classList.contains('active')) return;
      const data = stages[id];
      if (!data?.endAt) return;
      if (data.endAt <= now) setRowReady(id);
      else updateCountdown(id, data.endAt, data.startAt);
    });
  }, 500);
}

// ── Storage change listener (alarm fired while popup open) ─
if (typeof chrome !== 'undefined' && chrome.storage) chrome.storage.onChanged.addListener(changes => {
  if (!changes.stages) return;
  const stages = changes.stages.newValue || {};
  getActiveStages().forEach(s => {
    const id   = stageId(s.section, s.label);
    const data = stages[id];
    if (data?.status === 'ready') {
      const row = document.getElementById(`row-${id}`);
      if (row && !row.classList.contains('ready')) setRowReady(id);
    }
  });
});

// ── Settings UI ───────────────────────────────────────────
function initSettings() {
  const toggle    = document.getElementById('settingsToggle');
  const panel     = document.getElementById('settingsPanel');
  const input     = document.getElementById('cooldownInput');
  const saveBtn   = document.getElementById('saveCooldown');
  const labelEl   = document.getElementById('cooldownLabel');

  const mins = Math.round(cooldownMs / 60000);
  input.value = mins;
  labelEl.textContent = `Boss Drop Cooldown · ${mins} นาที / กล่อง`;

  toggle.addEventListener('click', () => {
    const isHidden = panel.classList.toggle('hidden');
    toggle.classList.toggle('active', !isHidden);
  });

  saveBtn.addEventListener('click', async () => {
    const m = Math.max(1, Math.min(120, parseInt(input.value, 10) || 14));
    input.value = m;
    cooldownMs  = m * 60 * 1000;
    await chrome.storage.local.set({ settings: { cooldownMs } });
    labelEl.textContent = `Boss Drop Cooldown · ${m} นาที / กล่อง`;
    saveBtn.textContent = '✔ บันทึกแล้ว';
    setTimeout(() => { saveBtn.textContent = 'บันทึก'; }, 1500);
  });
}

// ── Reset all ─────────────────────────────────────────────
function initResetAll() {
  document.getElementById('resetAll').addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'RESET_ALL' }, () => refreshAll());
  });
}

// ── Init ──────────────────────────────────────────────────
async function init() {
  const hasAPI = typeof chrome !== 'undefined' && chrome.storage;

  if (hasAPI) {
    const data = await chrome.storage.local.get(['settings', 'customStages', 'disabledDefaults']);
    cooldownMs   = data.settings?.cooldownMs ?? DEFAULT_COOLDOWN_MS;
    customStages = data.customStages ?? [];
    disabledSet  = new Set(data.disabledDefaults ?? []);
  }

  buildUI();
  initSettings();
  initResetAll();

  if (hasAPI) {
    await refreshAll();
    startTickLoop();
  }
}

init();
