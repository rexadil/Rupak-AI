# RUPAK Engineering Roadmap

This roadmap tracks the development trajectory of the RUPAK Bengali voice assistant from initial architectural foundation to production release.

---

## Phase 1: Architectural Foundation & Core Voice Engine (Completed)
- [x] Repository audit and full-stack structure establishment (Node.js Express + React 19).
- [x] Full-stack dev & build pipeline (`tsx` runtime + `esbuild` server bundling).
- [x] Bidirectional WebSocket streaming on `/live` with audio protocol contract.
- [x] Web Audio API 16kHz PCM capture and 24kHz PCM playback engine.
- [x] Barge-in & user interruption handler (`serverContent.interrupted`).
- [x] Centralized typed Tool Registry with Zod schema validation.
- [x] PermissionGuard with 4 risk tiers (`READ_ONLY`, `LOW_RISK_ACTION`, `APPROVAL_REQUIRED`, `RESTRICTED`).
- [x] MemoryEngine supporting working, preference, project, and factual memories.
- [x] Bengali-first Persona system prompt with honorific switching (আপনি / তুমি).
- [x] Security Audit Logger with real-time UI inspector.
- [x] Optical VoiceOrb communicating all 8 assistant states.
- [x] Comprehensive test runner with 20 unit and integration tests.

---

## Phase 2: Cloud Persistence & User Accounts
- [ ] Firebase Authentication integration (Google Sign-In, Email/Password).
- [ ] Cloud Firestore synchronization for persistent user memory stores.
- [ ] Multi-device session roaming and persistent history retrieval.
- [ ] Tenant-isolated security rules in `firestore.rules`.

---

## Phase 3: Cognitive & Multi-Tool Expansion
- [ ] Calendar, Reminder, and Note-taking tools with user approval flow.
- [ ] Extended reasoning switch to `gemini-3.8-live-extended-thinking` for complex multi-step workflows.
- [ ] Grounded real-time search & local weather tools.
- [ ] Audio sentiment and speech rate adaptation.

---

## Phase 4: Production Hardening & Native Packaging
- [ ] AudioWorklet replacement for ScriptProcessorNode for lower latency and thread offloading.
- [ ] Progressive Web App (PWA) manifest and offline shell cache.
- [ ] Electron / React Native shell for desktop and mobile voice wake-word triggers ("Hey Rupak" / "রূপক").
