# RUPAK Security Architecture & Boundary

## 1. Threat Model & Security Principles

RUPAK is engineered around strict defense-in-depth principles:
1. **Zero Client Secret Exposure**: Permanent Gemini API keys and cloud credentials reside exclusively on the server runtime (`process.env.GEMINI_API_KEY`). The frontend bundle contains zero secrets.
2. **Ephemeral Sessions**: Browser clients authenticate to `/live` via session tokens managed by `AuthContextManager`.
3. **Strict Isolation**: User memories, transcripts, and tool execution contexts are isolated by `userId`. Cross-user data contamination is programmatically impossible.
4. **Human-in-the-Loop Approval**: Privileged or mutating operations cannot execute automatically without verified user confirmation.
5. **Prohibited Execution**: Dangerous system-level commands or tools classified as `RESTRICTED` are rejected at the `PermissionGuard` layer before execution.

---

## 2. Tool Risk Classification

| Risk Level | Description | Permission Requirement |
| :--- | :--- | :--- |
| **READ_ONLY** | Queries, clock/time checks, diagnostics, searches | `NONE` (Auto-allowed with audit log) |
| **LOW_RISK_ACTION** | Appending non-destructive user memory, saving preferences | `NONE` (Auto-allowed with audit log) |
| **APPROVAL_REQUIRED** | Deleting memories, modifying project records, sensitive tasks | `USER_CONFIRMATION` (Modal prompt required) |
| **RESTRICTED** | Arbitrary shell execution, deletion of core system assets | `PROHIBITED` (Always blocked by PermissionGuard) |

---

## 3. Ephemeral Live Audio Authentication Flow

```
[Browser Client]
       |
       | 1. HTTP GET /api/config (Public settings only)
       v
[Node.js Server] (Validates environment & Gemini API key internally)
       |
       | 2. WebSocket ws://.../live + { type: 'client:init', sessionId }
       v
[LiveSessionManager]
       |
       | 3. Authenticates session, loads user context & memories
       | 4. Server calls ai.live.connect() using server secret
       v
[Google Gemini Live API] (Direct server-to-server TLS connection)
```

---

## 4. Audit & Observability

Every sensitive system transition is logged to `AuditLogger`:
- `AUTH_LOGIN` / `AUTH_LOGOUT`
- `VOICE_SESSION_START` / `VOICE_SESSION_END`
- `TOOL_CALLED` / `TOOL_APPROVED` / `TOOL_REJECTED` / `TOOL_FAILED`
- `MEMORY_SAVED` / `MEMORY_DELETED`
- `SECURITY_VIOLATION`

Logs include timestamps, actor `userId`, resource targets, execution duration in milliseconds, IP address, and outcome statuses (`SUCCESS`, `FAILURE`, `DENIED`).
