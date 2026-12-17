# RUPAK Windows Device Bridge Agent

A lightweight Node.js/TypeScript daemon that connects your Windows PC securely to the **RUPAK Brain** WebSocket endpoint (`/bridge`), enabling real Windows OS control via voice or text commands.

## Features

- **Authenticated Pairing:** Connects with `Authorization: Bearer <RUPAK_BRIDGE_TOKEN>` (validated with constant-time comparison on the server).
- **Heartbeat & Auto-Reconnect:** Sends heartbeats every 15 seconds and automatically reconnects with exponential backoff.
- **Safe Allowlisted Execution (`execFile` only, zero arbitrary `shell: true`):**
  - `open_app`: Launch allowlisted apps (`Notepad`, `Calculator`, `Chrome`, `Edge`, `VS Code`, `YouTube`, `Spotify`, `WhatsApp`).
  - `media_control`: Native Win32 media keys (`play_pause`, `next`, `previous`, `stop`, `mute`, `volume_up`, `volume_down`).
  - `device_setting`: Windows brightness, volume, and screen lock.
  - `system_info`: Real RAM, CPU, core count, hostname, and uptime metrics.
  - `run_pc_action`: Safe HTTPS URL launching (`open_url`), `clipboard_read`, and active window listing (`window_list`).

## Setup & Run (On Windows PC)

1. Navigate to this directory:
   ```bash
   cd bridge/windows-agent
   npm install
   ```

2. Export the bridge configuration matching your RUPAK server's `.env`:
   ```powershell
   $env:RUPAK_BRIDGE_URL="ws://localhost:3000/bridge"
   $env:RUPAK_BRIDGE_TOKEN="your_secure_token_matching_server"
   $env:RUPAK_DEVICE_NAME="Rex-Workstation"
   ```

3. Start the daemon:
   ```bash
   npm start
   ```

Once registered, RUPAK's HUD header indicator will show your Windows PC as online, and commands such as *"Chrome খোলো"* or *"পিসির RAM কত?"* will execute directly on your machine.
