# RUPAK Architecture Documentation

## 1. System Overview

**RUPAK (রূপক)** is a Hybrid ChatGPT Sky + Iron Man (J.A.R.V.I.S. / Ultron) Bengali AI executive companion engineered by **𝐑𝐄χ**. It pairs a fluid, obsidian-minimalist React 19 interface with a Node.js + Express backend orchestrating Gemini Live real-time audio (`gemini-4-live`), reasoning fallback (`gemini-4-hydrogen`), Smart Automation security, and a bidirectional Android/Windows Device Bridge.

---

## 2. Core Architectural Layers

```
+-----------------------------------------------------------------------------+
|                            1. UI LAYER (React 19)                           |
|  - RupakShell: Obsidian (#030508) Sky Canvas + Persona Selector             |
|  - RupakCore: 8-State Audio-Reactive Plasma/Glass Orb (motion/react)        |
|  - HolographicDisplay & RupakDynamicPanel: On-Demand Frosted HUD            |
|  - ToolApprovalModal & SystemStatusModal: Human-in-the-Loop & Bridge Status |
+--------------------------------------+--------------------------------------+
                                       |
               WebSocket (/live) & REST APIs (/api/devices, /api/cognitive)
                                       |
+--------------------------------------+--------------------------------------+
|                         2. VOICE & COGNITIVE RUNTIME                        |
|  - LiveSessionManager: Gemini Live API (v1beta) + Barge-in Interruption     |
|  - CognitivePipeline & IntentRouter: Fast-path Bengali + OS Tool Dispatch   |
|  - ModelConfig: Env-driven LIVE_MODEL (gemini-4-live) & FALLBACK_MODEL      |
+--------------------------------------+--------------------------------------+
                                       |
+--------------------------------------+--------------------------------------+
|                      3. DEVICE BRIDGE & ACTION SECURITY                     |
|  - DeviceBridgeManager (/bridge WS): Token Auth (timingSafeEqual),          |
|    Multi-OS Registry (Android + Windows), Heartbeats & Command RPC          |
|  - 23 Zod-Validated Tools (14 Core/External + 9 Unified OS Device Tools)    |
|  - Smart Automation: PermissionGuard + RiskClassifier + ActionEngine        |
|  - AuditLogger: Immutable telemetry for voice, tool, and bridge events      |
+-----------------------------------------------------------------------------+
                                       |
               Authenticated Device Bridge WebSocket (/bridge)
                                       |
+--------------------------------------+--------------------------------------+
|                         4. PAIRED OS DEVICE AGENTS                          |
|  - Windows Agent (bridge/windows-agent): Node/TS daemon using execFile      |
|  - Android Agent (bridge/android-agent-spec): Kotlin Foreground Service     |
|    & AccessibilityService skeletons                                         |
+-----------------------------------------------------------------------------+
```

---

## 3. Dual-WebSocket Multiplexing (`server/server.ts`)

Both `/live` (browser client audio/state) and `/bridge` (device agent control) share port `3000` using `{ noServer: true }` WebSocket servers routed cleanly via a unified HTTP `upgrade` listener.

- **Browser (`/live`)**: 16 kHz PCM microphone stream up, 24 kHz PCM audio + live transcripts + `server:display` + `server:devices_updated` down.
- **Device Agents (`/bridge`)**: Authenticate via `x-rupak-bridge-token` header or `authToken` inside `bridge:register`, maintain heartbeats via `bridge:heartbeat`, execute `bridge:execute_command` payloads, and return structured `bridge:command_result` frames.

---

## 4. Production Build & Verification

- Client bundle built via `vite build`.
- Server compiled via `esbuild` (`server/server.ts -> dist/server.cjs`).
- Serves on `0.0.0.0:3000` with full REST endpoints (`/api/health`, `/api/devices`, `/api/devices/:deviceId/command`, `/api/cognitive/process`, `/api/actions`, `/api/integrations/summary`).
