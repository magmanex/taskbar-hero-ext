// background.js — service worker

const DEFAULT_COOLDOWN_MS = 14 * 60 * 1000;

const SECTION_LABELS = {
  normal:    'Normal',
  nightmare: 'Nightmare',
  hell:      'Hell',
  torment:   'Torment',
};

// Alarm fired → mark stage ready + notify
chrome.alarms.onAlarm.addListener(async (alarm) => {
  const name = alarm.name;
  if (!name.includes('||')) return;

  const [section, stage] = name.split('||');

  const { stages = {} } = await chrome.storage.local.get('stages');
  if (stages[name]) {
    stages[name] = { status: 'ready', startAt: null, endAt: null };
    await chrome.storage.local.set({ stages });
  }

  const sectionLabel = SECTION_LABELS[section] ?? section;
  chrome.notifications.create(name, {
    type:     'basic',
    iconUrl:  'icons/icon128.png',
    title:    '⚔️ Taskbar Hero — พร้อมดรอป!',
    message:  `${sectionLabel} ${stage} กล่องบอสพร้อมดรอปแล้ว!`,
    priority: 2,
  });
});

// Messages from popup
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === 'START') {
    handleStart(msg.id, msg.cooldownMs).then(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg.type === 'STOP') {
    handleStop(msg.id).then(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg.type === 'RESET_ALL') {
    handleResetAll().then(() => sendResponse({ ok: true }));
    return true;
  }
});

async function getCooldownMs(override) {
  if (override) return override;
  const { settings = {} } = await chrome.storage.local.get('settings');
  return settings.cooldownMs ?? DEFAULT_COOLDOWN_MS;
}

async function handleStart(id, overrideCooldownMs) {
  const cd  = await getCooldownMs(overrideCooldownMs);
  const now = Date.now();
  const endAt = now + cd;

  const { stages = {} } = await chrome.storage.local.get('stages');
  stages[id] = { status: 'active', startAt: now, endAt };
  await chrome.storage.local.set({ stages });
  await chrome.alarms.create(id, { when: endAt });
}

async function handleStop(id) {
  const { stages = {} } = await chrome.storage.local.get('stages');
  stages[id] = { status: 'idle', startAt: null, endAt: null };
  await chrome.storage.local.set({ stages });
  await chrome.alarms.clear(id);
}

async function handleResetAll() {
  const { stages = {} } = await chrome.storage.local.get('stages');
  for (const id of Object.keys(stages)) {
    stages[id] = { status: 'idle', startAt: null, endAt: null };
    await chrome.alarms.clear(id);
  }
  await chrome.storage.local.set({ stages });
}
