# RUPAK Tool Policy & Smart Automation Standards

## 1. Objectives

The RUPAK Tool Architecture establishes a safe, predictable, and audited execution layer across both browser/cloud services and paired Android / Windows Device Bridge agents. Its core mandate is **Smart Automation**: fast, zero-friction execution for safe everyday actions paired with strict human-in-the-loop confirmation for sensitive operations and unconditional blocking of destructive actions.

---

## 2. Smart Automation Risk Tiers

1. **`READ_ONLY` (Auto-Execute)** — Time/date, memory recall, diagnostics, web search, weather, calendar read, system telemetry, screen capture analysis.
2. **`LOW_RISK_ACTION` (Auto-Execute)** — Save memory, calculate math, `open_app`, `media_control`, safe `device_setting` toggles (`wifi`, `bluetooth`, `volume`, `brightness`, `flashlight`, `dnd`, `dark_mode`), safe `run_pc_action` (`open_url`, `open_file`, `clipboard_read`, `clipboard_set`, `window_list`, `shell_allowlisted`), and non-destructive `ui_automation` (`scroll`, `swipe`, `back`, `home`, `recents`).
3. **`APPROVAL_REQUIRED` (Explicit User Confirmation Gate)** — `delete_user_memory`, `send_external_message`, `file_operations` (`write`/`delete`), `phone_call`, `send_sms_or_message`, `ui_automation` (`tap`, `type`, `type_text`), sensitive `device_setting` toggles (`hotspot`, `location`, `airplane_mode`, `lock_screen`), and `run_pc_action` (`shell_custom`, `run_command`, `kill_process`, `power_*`).
4. **`RESTRICTED` (Unconditionally Prohibited)** — Factory reset, wipe partition, disabling antivirus/Windows Defender/firewall, `rm -rf`, `format` / `diskpart` / `bcdedit` / `reg delete`, and credential exfiltration.

---

## 3. Registered Tools Matrix (23 Total)

### A. Core & Utility Tools (8)
- `get_current_time_and_date` (`READ_ONLY`)
- `save_user_memory` (`LOW_RISK_ACTION`)
- `recall_user_memory` (`READ_ONLY`)
- `delete_user_memory` (`APPROVAL_REQUIRED`)
- `system_diagnostics` (`READ_ONLY`)
- `web_search` (`READ_ONLY`)
- `get_weather` (`READ_ONLY`)
- `calculate_expression` (`READ_ONLY`)

### B. External Integration Tools (6)
- `calendar_service` (`READ_ONLY`)
- `task_manager` (`LOW_RISK_ACTION`)
- `notes_service` (`LOW_RISK_ACTION`)
- `send_external_message` (`APPROVAL_REQUIRED`)
- `browser_navigate` (`READ_ONLY`)
- `file_operations` (Dynamic: `READ_ONLY` for read/list, `APPROVAL_REQUIRED` for write/delete)

### C. Unified OS Device Bridge Tools (9)
Requires a paired Android or Windows agent connected on `/bridge`. Unpaired devices return an explicit `DEVICE_OFFLINE` error — never simulated success.

- `open_app` (`LOW_RISK_ACTION` — auto-executes)
- `device_setting` (Dynamic: safe toggles auto-execute; `hotspot`, `location`, `airplane_mode` -> `APPROVAL_REQUIRED`)
- `media_control` (`LOW_RISK_ACTION` — auto-executes)
- `screen_capture_and_analyze` (`READ_ONLY` — auto-executes)
- `system_info` (`READ_ONLY` — battery, RAM, CPU, Wi-Fi, OS status)
- `phone_call` (`APPROVAL_REQUIRED` — interactive confirmation required)
- `send_sms_or_message` (`APPROVAL_REQUIRED` — SMS/WhatsApp/Messenger confirmation required)
- `run_pc_action` (Dynamic: `open_url`/`open_file`/`clipboard_read`/`clipboard_set`/`window_list`/`shell_allowlisted` -> `LOW_RISK_ACTION`; `shell_custom`/`kill_process`/`power_*` -> `APPROVAL_REQUIRED`; destructive OS commands -> `RESTRICTED`)
- `ui_automation` (Dynamic: `scroll`/`swipe`/`back`/`home`/`recents` -> `LOW_RISK_ACTION`; `tap`/`type`/`type_text` -> `APPROVAL_REQUIRED`)

---

## 4. Execution Governance

1. **Runtime Zod Validation**: All arguments pass strict Zod schema validation in `shared/schemas/toolSchemas.ts`.
2. **Double Enforcement**: Both `PermissionGuard` (Live Voice & `ToolRegistry`) and `ActionEngine` (`RiskClassifier`) enforce Smart Automation policies before execution.
3. **Immutable Audit Trail**: All device bridge connections, dispatches, completions, rejections, and violations are recorded in `AuditLogger`.
