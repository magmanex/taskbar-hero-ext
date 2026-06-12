# Taskbar Hero Cooldown — Chrome Extension

Chrome Extension สำหรับนับถอยหลัง Boss Drop Cooldown ในเกม Taskbar Hero  
cooldown default **14 นาที / กล่อง** (ปรับได้ผ่าน UI)

---

## โครงสร้างไฟล์

```
manifest.json     — Manifest V3, permissions: storage + alarms + notifications
background.js     — Service worker: chrome.alarms, storage, notifications
popup.html        — UI shell (360px fixed width) + CSS inline
popup.js          — Build DOM, state machine, tick loop, sync กับ storage
icons/            — icon16/32/48/128.png
```

---

## Architecture

### State machine ต่อ stage
```
idle → active → ready → idle (click ↺ รีเซ็ต)
         ↓ (click ⏹ หยุด)
        idle
```

### Storage keys (`chrome.storage.local`)
| Key               | Type                              | Description |
|-------------------|-----------------------------------|-------------|
| `stages`          | `{ [id]: StageData }`             | timer state ต่อ stage |
| `settings`        | `{ cooldownMs: number }`          | cooldown ที่ user ตั้ง |
| `customStages`    | `Array<{ section, label }>`       | ด่านที่ user เพิ่มเอง |
| `disabledDefaults`| `string[]`                        | IDs ของ default stages ที่ซ่อนไว้ |

**StageData shape:** `{ status: 'idle'|'active'|'ready', startAt: number|null, endAt: number|null }`

**Stage ID format:** `"section||label"` เช่น `"normal||1-1"` — ใช้ร่วมกันทั้ง storage key, alarm name, DOM id prefix

### Popup ↔ Background message protocol
| type       | payload                        | action |
|------------|--------------------------------|--------|
| `START`    | `{ id, section, stage, cooldownMs }` | สร้าง alarm + บันทึก storage |
| `STOP`     | `{ id }`                       | clear alarm + idle ใน storage |
| `RESET_ALL`| —                              | clear ทุก alarm + idle ทุก stage |

Background อ่าน cooldownMs จาก message → fallback ไป `settings.cooldownMs` → fallback ไป 14 นาที

### ทำไม background จัดการ alarm
Service worker ทำงานต่อได้แม้ popup ปิด — ถ้าจัดการใน popup timer จะหายเมื่อปิด

---

## Sections และ Stages

| Section   | Default Stages                    | หมายเหตุ |
|-----------|-----------------------------------|----------|
| Normal    | 1-1, 1-4, 1-8, 2-3, 2-8          | ซ่อน/แสดงได้ |
| Nightmare | 1-1, 1-9, 3-5                     | ซ่อน/แสดงได้ |
| Hell      | 3-5                               | ซ่อน/แสดงได้ |
| Torment   | 1-3                               | ซ่อน/แสดงได้ + เพิ่มเองได้ |

Dropdown เลือกได้จาก 1-1 ถึง 3-10 (30 ตัวเลือก) กรอง duplicate ต่อ section อัตโนมัติ

---

## Features

### 1. ปรับ Cooldown
- ปุ่ม "⚙ ตั้งค่า" ใน header → เปิด settings panel
- input number (1–120 นาที) → กด "บันทึก"
- บันทึกลง `settings.cooldownMs` — มีผลกับตัวจับเวลา**ใหม่เท่านั้น** ตัวที่รันอยู่ใช้ endAt เดิม

### 2. เพิ่มด่านเอง
- ทุก section มี dropdown + ปุ่ม "+ เพิ่มด่าน" ด้านล่าง
- dropdown กรองด่านที่มีอยู่แล้วใน section นั้นออกอัตโนมัติ (ไม่ซ้ำ)
- บันทึกลง `customStages` array

### 3. ซ่อน/แสดง Default Stage
- ปุ่ม `–` บน row (ซ่อน) / `◎` (แสดงกลับ)
- เมื่อซ่อน: หยุด timer อัตโนมัติ, row จาง (opacity 0.3)
- ลบออกจาก list ไม่ได้ — แค่ซ่อน

### 4. ลบ Custom Stage
- ปุ่ม `✕` บน custom stage row
- หยุด timer → ลบออกจาก `customStages` → refresh dropdown

### 5. Torment Mode
- Section ใหม่, ไม่มี default stages
- ใช้ feature เพิ่มด่านเองทั้งหมด (ข้อ 2)

---

## UX States ที่มองเห็น

| State    | Row style               | Timer          | Action btn   |
|----------|-------------------------|----------------|--------------|
| idle     | border dim              | `–`            | `▶ เริ่ม`    |
| active   | border amber + bg warm  | `MM:SS`        | `⏹ หยุด`    |
| ready    | border green + pulse    | `✔ พร้อม!`    | `↺ รีเซ็ต`   |
| disabled | opacity 0.3             | `–` (frozen)   | (ไม่ทำงาน)  |

---

## การ Load Extension (dev)

1. เปิด `chrome://extensions`
2. เปิด Developer mode
3. กด **Load unpacked** → เลือก folder นี้
4. ไม่มี build step — แก้ไฟล์แล้ว **Reload** extension ได้เลย

---

## จุดสำคัญเมื่อแก้โค้ด

- **`DEFAULT_COOLDOWN_MS`** ประกาศแยกใน `background.js` และ `popup.js` — ถ้าเปลี่ยนค่า default ต้องแก้ทั้งสองไฟล์
- **Stage ID format** `"section||label"` ใช้ร่วมกันทุกที่ — อย่าเปลี่ยน separator
- **Custom stages** เก็บใน `customStages` ใน storage — `STAGE_DEFS` ใน popup.js คือ default เท่านั้น
- **Progress bar** คำนวณจาก `startAt` และ `endAt` ที่เก็บใน storage — ไม่ใช่ cooldownMs ปัจจุบัน
- Background service worker อาจถูก terminate ได้ — อย่าเก็บ state ใน memory ใช้ `chrome.storage` เสมอ

---

## แนวทางพัฒนาต่อ

- **เพิ่ม default stage**: แก้ `STAGE_DEFS` ใน `popup.js`
- **เพิ่ม section ใหม่**: เพิ่มใน `SECTION_META` + `SECTIONS` array + CSS `.section-label.{name}` + `.section-{name} .stage-name`
- **เปลี่ยน dropdown range**: แก้ loop `ALL_STAGE_OPTIONS` ใน `popup.js`
- **เปลี่ยนสี theme**: แก้ CSS ใน `popup.html` (ทั้งหมด inline)
