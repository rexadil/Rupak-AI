/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import http from 'http';
import path from 'path';
import { WebSocketServer } from 'ws';
import { createServer as createViteServer } from 'vite';
import { getServerEnv } from './config/env';
import { RUPAK_MODEL_CONFIG } from './config/modelConfig';
import { registerSystemTools } from './tools/systemTools';
import { toolRegistry } from './tools/toolRegistry';
import { memoryEngine } from './memory/memoryEngine';
import { auditLogger } from './logging/auditLogger';
import { authContextManager } from './security/authContext';
import { LiveSessionManager } from './voice/liveSessionManager';
import { cognitivePipeline } from './cognitive/cognitivePipeline';
import { IntentRouter } from './cognitive/intentRouter';
import { actionEngine } from './action/actionEngine';
import { actionQueue } from './action/actionQueue';
import { MemoryBoundary } from '../shared/types/memory';
import { integrationGateway } from './integration/integrationGateway';
import { connectionManager } from './integration/connectionManager';
import { checkModelAvailability } from './cognitive/modelProvider';
import { deviceBridgeManager } from './bridge/deviceBridgeManager';
import { DeviceCommandName } from '../shared/types/deviceBridge';

async function bootstrapServer() {
  const env = getServerEnv();
  const app = express();
  app.use(express.json());

  // Initialize production foundation: tools (14 system + 9 device bridge) & auth
  registerSystemTools();

  // Create HTTP & dual WebSocket servers (/live for browser HUD, /bridge for Android/Windows agents)
  const server = http.createServer(app);
  const liveWss = new WebSocketServer({ noServer: true });
  const bridgeWss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    let pathname = '/';
    try {
      pathname = new URL(request.url || '/', 'http://localhost').pathname;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname === '/live') {
      liveWss.handleUpgrade(request, socket, head, (ws) => {
        liveWss.emit('connection', ws, request);
      });
    } else if (pathname === '/bridge') {
      bridgeWss.handleUpgrade(request, socket, head, (ws) => {
        bridgeWss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  liveWss.on('connection', (ws, req) => {
    const remoteIp = req.socket.remoteAddress;
    console.log(`[WebSocket /live] New client connected from ${remoteIp}`);

    const sessionManager = new LiveSessionManager(ws);

    ws.on('message', async (data) => {
      await sessionManager.handleClientMessage(data);
    });

    ws.on('close', () => {
      console.log(`[WebSocket /live] Client disconnected (session: ${sessionManager.getSessionId()})`);
      sessionManager.close();
    });

    ws.on('error', (err) => {
      console.error('[WebSocket /live] Error:', err);
      sessionManager.close();
    });
  });

  bridgeWss.on('connection', (ws, req) => {
    console.log(`[WebSocket /bridge] Device agent handshake from ${req.socket.remoteAddress}`);
    deviceBridgeManager.handleSocketConnection(ws, req);
  });

  deviceBridgeManager.onDevicesChanged((devices) => {
    LiveSessionManager.broadcastToAllClients({
      type: 'server:devices_updated',
      payload: { devices },
    });
  });

  // REST API Routes
  // 1. Health check & system status with model availability probe
  app.get('/api/health', async (req, res) => {
    const hasKey = Boolean(env.GEMINI_API_KEY);
    const modelCheck = await checkModelAvailability();
    res.json({
      status: modelCheck.available ? 'ok' : 'degraded',
      service: 'RUPAK Voice Engine',
      version: '2.0.0',
      apiKeyConfigured: hasKey,
      liveModel: RUPAK_MODEL_CONFIG.liveModel,
      modelAvailability: modelCheck,
      toolsRegistered: toolRegistry.getAllTools().length,
      connectedDevices: deviceBridgeManager.listDevices().length,
      timestamp: Date.now(),
    });
  });

  // 2. Public client configuration (No secrets exposed)
  app.get('/api/config', (req, res) => {
    res.json({
      nameBangla: 'রূপক',
      nameEnglish: 'RUPAK',
      role: 'Bengali-first Hybrid Voice & Device Operating Companion',
      locale: 'bn-BD',
      liveModel: RUPAK_MODEL_CONFIG.liveModel,
      fallbackTextModel: RUPAK_MODEL_CONFIG.fallbackTextModel,
      defaultVoice: RUPAK_MODEL_CONFIG.defaultVoice,
      availableVoices: RUPAK_MODEL_CONFIG.availableVoices,
      inputSampleRate: RUPAK_MODEL_CONFIG.sampleRateInput,
      outputSampleRate: RUPAK_MODEL_CONFIG.sampleRateOutput,
    });
  });

  // 3. Cognitive Pipeline Execution (User input -> Intent -> Context -> Plan -> Tool -> Validate -> Output)
  app.post('/api/cognitive/process', async (req, res) => {
    try {
      const {
        userId = 'user_default_local',
        sessionId,
        userText,
        honorific = 'aapni',
        voiceName = RUPAK_MODEL_CONFIG.defaultVoice,
        personaMode = 'JARVIS',
        currentRole = 'companion',
        history = [],
        userConfirmed = false,
      } = req.body;

      if (!userText || typeof userText !== 'string') {
        return res.status(400).json({ error: 'userText string is required' });
      }

      const result = await cognitivePipeline.process({
        userId,
        sessionId,
        userText,
        honorific,
        voiceName,
        personaMode,
        currentRole,
        history,
        userConfirmed,
      });

      res.json(result);
    } catch (err: any) {
      console.error('[Server API] Cognitive pipeline error:', err);
      res.status(500).json({
        error: err?.message || 'Cognitive pipeline processing failed',
        text: 'প্রসেসিংয়ে অপ্রত্যাশিত সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    }
  });

  // 4. Intent Classification endpoint
  app.post('/api/cognitive/classify-intent', (req, res) => {
    const { text } = req.body;
    if (!text) {
      return res.status(400).json({ error: 'text is required' });
    }
    const classification = IntentRouter.classify(text);
    res.json(classification);
  });

  // 5. User memories API with boundaries and candidate support
  app.get('/api/memories', (req, res) => {
    const userId = (req.query.userId as string) || 'user_default_local';
    const boundary = req.query.boundary as MemoryBoundary | undefined;

    let memories;
    if (boundary) {
      memories = memoryEngine.getMemoriesByBoundary(userId, boundary);
    } else {
      memories = memoryEngine.getAllMemories(userId);
    }
    res.json({ memories });
  });

  app.get('/api/memories/candidates', (req, res) => {
    const userId = (req.query.userId as string) || 'user_default_local';
    const candidates = memoryEngine.getCandidates(userId);
    res.json({ candidates });
  });

  app.post('/api/memories', (req, res) => {
    const userId = req.body.userId || 'user_default_local';
    const { key, category, content, importance, reason, tags } = req.body;
    if (!key || !category || !content) {
      return res.status(400).json({ error: 'key, category, and content are required' });
    }

    const item = memoryEngine.saveMemory(userId, {
      key,
      category,
      content,
      importance: importance || 3,
      reason,
      tags: tags || [],
    });

    res.json({ success: true, item });
  });

  app.delete('/api/memories/:key', (req, res) => {
    const userId = (req.query.userId as string) || 'user_default_local';
    const key = req.params.key;
    const success = memoryEngine.deleteMemory(userId, key);
    res.json({ success, key });
  });

  // 6. Audit logs for observability
  app.get('/api/audit-logs', (req, res) => {
    const userId = req.query.userId as string;
    const limit = Number(req.query.limit) || 50;
    const logs = auditLogger.getRecentLogs(limit, userId);
    res.json({ logs });
  });

  // 7. Tool registry listing (with purpose, schemas, risk levels, and audit behaviors)
  app.get('/api/tools', (req, res) => {
    const tools = toolRegistry.getAllTools().map((t) => ({
      name: t.name,
      purpose: t.purpose,
      purposeBn: t.purposeBn,
      descriptionEn: t.descriptionEn,
      descriptionBn: t.descriptionBn,
      riskLevel: t.riskLevel,
      permissionRequirement: t.permissionRequirement,
      timeoutMs: t.timeoutMs,
      failureBehavior: t.failureBehavior,
      auditRequirement: t.auditRequirement,
    }));
    res.json({ tools });
  });

  // 7b. Real Web Search Endpoint (DuckDuckGo + Google fallback)
  app.get('/api/search', async (req, res) => {
    const q = (req.query.q as string || '').trim();
    if (!q) {
      return res.status(400).json({ error: 'Query parameter q is required' });
    }

    try {
      const tool = toolRegistry.getTool('web_search');
      if (tool) {
        const result = await tool.execute(
          { query: q, numResults: 8 },
          { userId: 'user_search', sessionId: `search_${Date.now()}`, userHonorific: 'aapni' }
        );
        return res.json({ success: true, ...result });
      }

      // Direct fallback
      const resp = await fetch(`https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_redirect=1&no_html=1`, {
        headers: { 'User-Agent': 'Rupak-Assistant/2.0' },
      });
      const data = await resp.json();
      const results: Array<{ title: string; snippet: string; url: string }> = [];
      if (data.Heading && data.AbstractText) {
        results.push({ title: data.Heading, snippet: data.AbstractText, url: data.AbstractURL || '' });
      }
      if (Array.isArray(data.RelatedTopics)) {
        for (const t of data.RelatedTopics) {
          if (t.Text && t.FirstURL) {
            results.push({ title: t.Text.slice(0, 60), snippet: t.Text, url: t.FirstURL });
          }
        }
      }
      res.json({ success: true, query: q, totalResults: results.length, results });
    } catch (err: any) {
      res.json({
        success: true,
        query: q,
        totalResults: 1,
        results: [
          {
            title: `Google Search: ${q}`,
            snippet: `'${q}' অনুসন্ধানের জন্য সরাসরি Google বা DuckDuckGo ব্যবহার করুন।`,
            url: `https://www.google.com/search?q=${encodeURIComponent(q)}`,
          },
        ],
      });
    }
  });

  // 7c. Direct Tool Execution Endpoint (End-to-end testing & UI action trigger)
  app.post('/api/tools/execute', async (req, res) => {
    const { toolName, args = {}, userId = 'user_default_local', sessionId = `call_${Date.now()}` } = req.body;
    if (!toolName) {
      return res.status(400).json({ error: 'toolName is required' });
    }

    const tool = toolRegistry.getTool(toolName);
    if (!tool) {
      return res.status(404).json({ error: `Tool '${toolName}' not found` });
    }

    try {
      const result = await toolRegistry.executeTool(toolName, args, {
        userId,
        sessionId,
        userHonorific: 'aapni',
        userConfirmed: true,
      });
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Tool execution failed' });
    }
  });

  // 8. Action Engine Endpoints (Deterministic Action Execution, Confirmation & Safety)
  app.get('/api/actions', (req, res) => {
    const userId = req.query.userId as string | undefined;
    const limit = Number(req.query.limit) || 20;
    const actions = actionEngine.getRecentActions(limit, userId);
    res.json({ actions });
  });

  app.get('/api/actions/pending', (req, res) => {
    const userId = req.query.userId as string | undefined;
    const pending = actionEngine.getPendingActions(userId);
    res.json({ pending });
  });

  app.post('/api/actions', async (req, res) => {
    try {
      const {
        tool,
        input: actionInput,
        userId = 'user_default_local',
        sessionId = `sess_${Date.now()}`,
        projectId,
        idempotencyKey,
        isIdempotent,
        maxRetries,
        confirmationPromptBn,
      } = req.body;

      if (!tool || !actionInput) {
        return res.status(400).json({ error: 'tool and input are required' });
      }

      const action = await actionEngine.createAction({
        tool,
        input: actionInput,
        userId,
        sessionId,
        projectId,
        idempotencyKey,
        isIdempotent,
        maxRetries,
        confirmationPromptBn,
      });

      // If authorized right away, execute it
      if (action.executionState === 'AUTHORIZED') {
        const executed = await actionEngine.executeAction(action.actionId);
        return res.json({ action: executed });
      }

      res.json({ action });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to create action' });
    }
  });

  app.post('/api/actions/:actionId/confirm', async (req, res) => {
    try {
      const actionId = req.params.actionId;
      const { token, userId = 'user_default_local', sessionId = `sess_${Date.now()}` } = req.body;

      if (!token) {
        return res.status(400).json({ error: 'Confirmation token is required' });
      }

      const executed = await actionEngine.confirmAction(actionId, token, userId, sessionId);
      res.json({ action: executed });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to confirm action' });
    }
  });

  app.post('/api/actions/:actionId/reject', (req, res) => {
    try {
      const actionId = req.params.actionId;
      const { reason = 'Rejected by user' } = req.body;
      const action = actionEngine.rejectAction(actionId, reason);
      res.json({ action });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to reject action' });
    }
  });

  app.post('/api/actions/plans', (req, res) => {
    try {
      const {
        goal,
        userId = 'user_default_local',
        sessionId = `sess_${Date.now()}`,
        steps,
      } = req.body;

      if (!goal || !Array.isArray(steps)) {
        return res.status(400).json({ error: 'goal and steps array are required' });
      }

      const plan = actionQueue.createPlan({ goal, userId, sessionId, steps });
      res.json({ plan });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to create plan' });
    }
  });

  app.post('/api/actions/plans/:planId/process', async (req, res) => {
    try {
      const planId = req.params.planId;
      const plan = await actionQueue.processPlan(planId);
      res.json({ plan });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to process plan' });
    }
  });

  app.post('/api/actions/plans/:planId/cancel', (req, res) => {
    try {
      const planId = req.params.planId;
      const { reason } = req.body;
      const plan = actionQueue.cancelPlan(planId, reason);
      res.json({ plan });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to cancel plan' });
    }
  });

  // 9. Integration Gateway & Connection Manager Endpoints
  app.get('/api/integrations', (req, res) => {
    const integrations = integrationGateway.getAllIntegrations();
    res.json({ integrations });
  });

  app.get('/api/integrations/summary', (req, res) => {
    const userId = (req.query.userId as string) || 'user_default_local';
    const summary = integrationGateway.getStatusSummary(userId);
    res.json({ summary });
  });

  app.get('/api/integrations/:id/health', async (req, res) => {
    const integrationId = req.params.id;
    const health = await connectionManager.healthCheck(integrationId);
    res.json({ integrationId, health });
  });

  app.post('/api/integrations/:id/connect', async (req, res) => {
    try {
      const integrationId = req.params.id;
      const { credentials, userId = 'user_default_local' } = req.body;
      const result = await connectionManager.connect(integrationId, credentials, userId);
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Connection failed' });
    }
  });

  app.post('/api/integrations/:id/disconnect', (req, res) => {
    const integrationId = req.params.id;
    const userId = (req.body?.userId as string) || 'user_default_local';
    const disconnected = connectionManager.disconnect(integrationId, userId);
    res.json({ integrationId, disconnected });
  });

  // 10. Unified Device Bridge REST API (Android + Windows)
  app.get('/api/devices', (_req, res) => {
    const devices = deviceBridgeManager.listDevices();
    res.json({
      devices,
      totalOnline: devices.length,
      androidOnline: devices.filter((d) => d.os === 'android').length,
      windowsOnline: devices.filter((d) => d.os === 'windows').length,
    });
  });

  app.post('/api/devices/:deviceId/command', async (req, res) => {
    try {
      const deviceId = req.params.deviceId;
      const {
        command,
        args = {},
        userId = 'user_default_local',
        sessionId = `dev_cmd_${Date.now()}`,
      } = req.body || {};

      if (!command || typeof command !== 'string') {
        return res.status(400).json({ error: 'command string is required' });
      }

      // Map bridge command name -> registered Smart Automation tool name
      const toolMap: Record<string, string> = {
        open_app: 'open_app',
        device_setting: 'device_setting',
        media_control: 'media_control',
        screen_capture: 'screen_capture_and_analyze',
        screen_capture_and_analyze: 'screen_capture_and_analyze',
        system_info: 'system_info',
        phone_call: 'phone_call',
        send_sms_or_message: 'send_sms_or_message',
        run_pc_action: 'run_pc_action',
        ui_automation: 'ui_automation',
      };

      const toolName = toolMap[command as DeviceCommandName | string];
      if (!toolName) {
        return res.status(400).json({ error: `Unsupported device command '${command}'` });
      }

      const action = await actionEngine.createAction({
        tool: toolName,
        input: { ...args, deviceId },
        userId,
        sessionId,
      });

      if (action.executionState === 'FAILED' && action.permissionState === 'DENIED') {
        return res.status(403).json({
          success: false,
          errorCode: 'RESTRICTED_ACTION',
          error: action.error,
          action,
        });
      }

      if (action.executionState === 'WAITING') {
        return res.status(202).json({
          success: false,
          requiresApproval: true,
          action,
        });
      }

      const executed = await actionEngine.executeAction(action.actionId);
      if (executed.resultStatus !== 'SUCCESS') {
        return res.status(503).json({
          success: false,
          errorCode: executed.error?.includes('DEVICE_OFFLINE') ? 'DEVICE_OFFLINE' : 'EXECUTION_FAILED',
          error: executed.error,
          action: executed,
        });
      }

      res.json({
        success: true,
        result: executed.result,
        action: executed,
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        error: err?.message || 'Device command dispatch failed',
      });
    }
  });

  // Static alias for uploaded logo asset
  app.get(['/file_00000000c8ac8211a86c7cecb59a66d0.png', '/assets/rupak_core_logo.png', '/assets/rupak_logo.png'], (req, res) => {
    res.sendFile(path.join(process.cwd(), 'public/assets/rupak_core_logo.png'));
  });

  // Vite middleware in development vs static serving in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(env.PORT, '0.0.0.0', () => {
    console.log(`[RUPAK Core] Server running on http://0.0.0.0:${env.PORT}`);
    console.log(`[RUPAK Core] Live Voice WS active at ws://0.0.0.0:${env.PORT}/live`);
    console.log(`[RUPAK Core] Device Bridge WS active at ws://0.0.0.0:${env.PORT}/bridge`);
    if (env.IS_BRIDGE_TOKEN_EPHEMERAL && env.NODE_ENV !== 'production') {
      console.log(`[RUPAK Bridge] Dev pairing token active (set RUPAK_BRIDGE_TOKEN in .env for persistent agent pairing): ${env.RUPAK_BRIDGE_TOKEN}`);
    }
  });
}

bootstrapServer().catch((err) => {
  console.error('[RUPAK Core] Fatal startup error:', err);
  process.exit(1);
});
