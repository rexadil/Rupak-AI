# RUPAK Android Device Bridge Specification (Kotlin / Android)

This directory defines the architecture, WebSocket JSON contract, Android permissions, and starter Kotlin implementation for pairing an Android device with **RUPAK Brain** (`/bridge`).

---

## 1. Architecture Overview

1. **`RupakBridgeService` (`ForegroundService`):**
   - Maintains a persistent OkHttp WebSocket connection to `wss://<host>/bridge` with header `Authorization: Bearer <RUPAK_BRIDGE_TOKEN>`.
   - Emits `bridge:register` on connect and `bridge:heartbeat` (with battery % & foreground app) every 15 seconds.
   - Dispatches incoming `bridge:execute` payloads to `CommandRouter` and returns `bridge:command_result` with execution proof and latency.
2. **`RupakAccessibilityService` (`AccessibilityService`):**
   - Enables `ui_automation` (`tap` by visible text/node ID, `type` via `ACTION_SET_TEXT`, `scroll`, `back`, `home`, `recents`) and active window content extraction for `screen_capture`.
3. **System APIs (`CommandRouter`):**
   - **Apps (`open_app`):** `PackageManager.getLaunchIntentForPackage(...)` + explicit friendly name-to-package map (`com.google.android.youtube`, `com.android.chrome`, `com.whatsapp`, `com.spotify.music`).
   - **Settings (`device_setting`):** `AudioManager` (volume), `CameraManager.setTorchMode` (flashlight), `NotificationManager.setInterruptionFilter` (DND), `Settings.System.SCREEN_BRIGHTNESS` (`WRITE_SETTINGS`), and Quick Settings panels for Wi-Fi/Bluetooth on Android 10+.
   - **Media (`media_control`):** `AudioManager.dispatchMediaKeyEvent(KeyEvent)` (`KEYCODE_MEDIA_PLAY_PAUSE`, `NEXT`, `PREVIOUS`, `STOP`).
   - **Calls (`phone_call` — Approval Required):** `Intent(Intent.ACTION_CALL)` / `TelecomManager` (requires `CALL_PHONE` runtime permission).
   - **SMS (`send_sms_or_message` — Approval Required):** `SmsManager.getDefault().sendTextMessage(...)` (requires `SEND_SMS` runtime permission).
   - **Telemetry (`system_info`):** `BatteryManager`, `ActivityManager.MemoryInfo`, `StatFs`, `ConnectivityManager`.

---

## 2. Required Android Manifest Permissions

```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_CONNECTED_DEVICE" />
<uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />
<uses-permission android:name="android.permission.CALL_PHONE" />
<uses-permission android:name="android.permission.SEND_SMS" />
<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
<uses-permission android:name="android.permission.ACCESS_NOTIFICATION_POLICY" />
<uses-permission android:name="android.permission.WRITE_SETTINGS" />
<uses-permission android:name="android.permission.QUERY_ALL_PACKAGES" />
```

---

## 3. WebSocket JSON Protocol Contract (`/bridge`)

### Agent -> Server (`bridge:register`)
```json
{
  "type": "bridge:register",
  "payload": {
    "deviceId": "android_pixel_rex",
    "deviceName": "REX Android Phone",
    "os": "android",
    "osVersion": "Android 15",
    "agentVersion": "1.0.0",
    "capabilities": [
      "open_app",
      "device_setting",
      "media_control",
      "screen_capture",
      "system_info",
      "phone_call",
      "send_sms_or_message",
      "ui_automation"
    ],
    "batteryLevel": 84
  }
}
```

### Server -> Agent (`bridge:execute`)
```json
{
  "type": "bridge:execute",
  "payload": {
    "commandId": "cmd_1765980000_ab12",
    "command": "open_app",
    "args": { "appName": "YouTube" },
    "requestedAt": 1765980000000,
    "requestedByUserId": "user_default_local",
    "riskLevel": "LOW_RISK_ACTION"
  }
}
```

### Agent -> Server (`bridge:command_result`)
```json
{
  "type": "bridge:command_result",
  "payload": {
    "commandId": "cmd_1765980000_ab12",
    "success": true,
    "messageBn": "YouTube চালু করা হয়েছে।",
    "data": { "packageName": "com.google.android.youtube" }
  }
}
```

---

## 4. Starter Kotlin Files

- [`RupakBridgeService.kt`](./RupakBridgeService.kt) — Persistent OkHttp WebSocket ForegroundService with heartbeat & reconnect.
- [`RupakAccessibilityService.kt`](./RupakAccessibilityService.kt) — Accessibility UI gestures & active screen node inspection.
- [`CommandRouter.kt`](./CommandRouter.kt) — Safe Android Intent, AudioManager, CameraManager, SmsManager, and Battery telemetry executor.
