/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ActionExecutionState,
  ActionRecord,
  ActionRiskLevel,
  ActionResultStatus,
  ConfirmationState,
  PermissionState,
} from '../../shared/types/action';
import { toolRegistry } from '../tools/toolRegistry';
import { auditLogger } from '../logging/auditLogger';
import { RiskClassifier } from './riskClassifier';
import { ConfirmationEngine } from './confirmationEngine';
import { ActionVerifier } from './actionVerifier';

export class ActionEngine {
  private static instance: ActionEngine;
  private actions: Map<string, ActionRecord> = new Map();
  private idempotencyStore: Map<
    string,
    {
      actionId: string;
      result: any;
      status: ActionResultStatus;
      completedAt: number;
    }
  > = new Map();

  private constructor() {}

  public static getInstance(): ActionEngine {
    if (!ActionEngine.instance) {
      ActionEngine.instance = new ActionEngine();
    }
    return ActionEngine.instance;
  }

  /**
   * Resets internal state (useful for tests)
   */
  public resetState(): void {
    this.actions.clear();
    this.idempotencyStore.clear();
  }

  /**
   * Creates an action, classifies risk, validates schemas, and sets permission/confirmation states.
   */
  public async createAction(params: {
    tool: string;
    input: Record<string, any>;
    userId: string;
    sessionId: string;
    projectId?: string;
    idempotencyKey?: string;
    isIdempotent?: boolean;
    maxRetries?: number;
    confirmationPromptBn?: string;
  }): Promise<ActionRecord> {
    const startTime = Date.now();
    const actionId = `act_${startTime}_${Math.random().toString(36).substring(2, 8)}`;
    const toolDef = toolRegistry.getTool(params.tool);

    const inputHash = ConfirmationEngine.hashInput(params.input);

    if (!toolDef) {
      const failedRecord: ActionRecord = {
        actionId,
        tool: params.tool,
        input: params.input,
        inputHash,
        userId: params.userId,
        sessionId: params.sessionId,
        projectId: params.projectId,
        riskLevel: 'RESTRICTED',
        permissionState: 'DENIED',
        confirmationState: 'NONE',
        executionState: 'FAILED',
        resultStatus: 'FAILED',
        error: `Tool '${params.tool}' is not registered in RUPAK.`,
        retryCount: 0,
        maxRetries: 0,
        isIdempotent: false,
        createdAt: startTime,
        updatedAt: startTime,
        completedAt: startTime,
      };
      this.actions.set(actionId, failedRecord);

      auditLogger.log(
        'TOOL_FAILED',
        params.userId,
        `action:${actionId}`,
        'FAILURE',
        { tool: params.tool, error: 'Tool not found' },
        params.sessionId
      );

      return failedRecord;
    }

    // 1. Validate Input Schema against Zod
    if (toolDef.inputSchema) {
      const parseRes = toolDef.inputSchema.safeParse(params.input);
      if (!parseRes.success) {
        const validationError = `Input validation failed: ${parseRes.error.issues.map((i) => i.message).join(', ')}`;
        const failedRecord: ActionRecord = {
          actionId,
          tool: params.tool,
          input: params.input,
          inputHash,
          userId: params.userId,
          sessionId: params.sessionId,
          projectId: params.projectId,
          riskLevel: toolDef.riskLevel,
          permissionState: 'DENIED',
          confirmationState: 'NONE',
          executionState: 'FAILED',
          resultStatus: 'FAILED',
          error: validationError,
          retryCount: 0,
          maxRetries: 0,
          isIdempotent: false,
          createdAt: startTime,
          updatedAt: startTime,
          completedAt: startTime,
        };
        this.actions.set(actionId, failedRecord);

        auditLogger.log(
          'TOOL_FAILED',
          params.userId,
          `action:${actionId}`,
          'FAILURE',
          { tool: params.tool, error: validationError },
          params.sessionId
        );

        return failedRecord;
      }
    }

    // 2. Risk Policy Classification
    const riskLevel: ActionRiskLevel = RiskClassifier.classify(toolDef, params.input);

    const record: ActionRecord = {
      actionId,
      tool: params.tool,
      input: params.input,
      inputHash,
      userId: params.userId,
      sessionId: params.sessionId,
      projectId: params.projectId,
      riskLevel,
      permissionState: 'DENIED',
      confirmationState: 'NONE',
      executionState: 'PENDING',
      retryCount: 0,
      maxRetries: params.maxRetries ?? (riskLevel === 'READ_ONLY' ? 1 : 0),
      isIdempotent: params.isIdempotent ?? (riskLevel === 'READ_ONLY'),
      idempotencyKey: params.idempotencyKey,
      confirmationPromptBn: params.confirmationPromptBn,
      createdAt: startTime,
      updatedAt: startTime,
    };

    // 3. Permission Evaluation
    if (riskLevel === 'RESTRICTED') {
      record.permissionState = 'DENIED';
      record.executionState = 'FAILED';
      record.resultStatus = 'FAILED';
      record.error = `Restricted action blocked by policy. Safeguards cannot be bypassed.`;
      this.actions.set(actionId, record);

      auditLogger.log(
        'SECURITY_VIOLATION',
        params.userId,
        `action:${actionId}`,
        'DENIED',
        { tool: params.tool, riskLevel: 'RESTRICTED' },
        params.sessionId
      );

      return record;
    }

    if (riskLevel === 'APPROVAL_REQUIRED') {
      record.permissionState = 'REQUIRES_CONFIRMATION';
      record.confirmationState = 'PENDING';
      record.executionState = 'WAITING';

      const confirmationReq = ConfirmationEngine.createConfirmationRequest(record);
      record.confirmationToken = confirmationReq.token;
      record.confirmationExpiresAt = confirmationReq.expiresAt;
      record.confirmationPromptBn = confirmationReq.promptBn;

      this.actions.set(actionId, record);

      auditLogger.log(
        'ACTION_CONFIRMATION_REQUESTED',
        params.userId,
        `action:${actionId}`,
        'PENDING',
        {
          tool: params.tool,
          riskLevel,
          expiresAt: confirmationReq.expiresAt,
        },
        params.sessionId
      );

      return record;
    }

    // READ_ONLY or LOW_RISK_ACTION: Granted unconditionally
    record.permissionState = 'GRANTED';
    record.confirmationState = 'NONE';
    record.executionState = 'AUTHORIZED';
    this.actions.set(actionId, record);

    auditLogger.log(
      'ACTION_CREATED',
      params.userId,
      `action:${actionId}`,
      'SUCCESS',
      { tool: params.tool, riskLevel },
      params.sessionId
    );

    return record;
  }

  /**
   * Confirms a pending action with a secure token, strictly verifying owner, session, and input integrity.
   */
  public async confirmAction(
    actionId: string,
    token: string,
    userId: string,
    sessionId: string
  ): Promise<ActionRecord> {
    const action = this.actions.get(actionId);
    if (!action) {
      throw new Error(`Action '${actionId}' not found.`);
    }

    if (action.executionState !== 'WAITING' || action.confirmationState !== 'PENDING') {
      throw new Error(`Action '${actionId}' is not awaiting confirmation (state: ${action.executionState}).`);
    }

    // Security checks: token validity, TTL, user binding, session binding, and input hash binding
    const validation = ConfirmationEngine.validateConfirmation(
      actionId,
      token,
      userId,
      sessionId,
      action.inputHash
    );

    if (!validation.valid) {
      action.confirmationState = 'REJECTED';
      action.permissionState = 'DENIED';
      action.executionState = 'FAILED';
      action.error = validation.error;
      action.updatedAt = Date.now();

      auditLogger.log(
        'SECURITY_VIOLATION',
        userId,
        `action:${actionId}`,
        'DENIED',
        { error: validation.error, tool: action.tool },
        sessionId
      );

      return action;
    }

    action.confirmationState = 'CONFIRMED';
    action.permissionState = 'GRANTED';
    action.executionState = 'AUTHORIZED';
    action.updatedAt = Date.now();

    auditLogger.log(
      'ACTION_CONFIRMED',
      userId,
      `action:${actionId}`,
      'SUCCESS',
      { tool: action.tool },
      sessionId
    );

    // Execute immediately now that explicit verified authorization is established
    return this.executeAction(actionId);
  }

  /**
   * Rejects / cancels a pending action.
   */
  public rejectAction(actionId: string, reason = 'User denied confirmation'): ActionRecord {
    const action = this.actions.get(actionId);
    if (!action) {
      throw new Error(`Action '${actionId}' not found.`);
    }

    ConfirmationEngine.revokeConfirmation(actionId);
    action.confirmationState = 'REJECTED';
    action.executionState = 'CANCELLED';
    action.error = reason;
    action.updatedAt = Date.now();
    action.completedAt = Date.now();

    auditLogger.log(
      'ACTION_CANCELLED',
      action.userId,
      `action:${actionId}`,
      'DENIED',
      { tool: action.tool, reason },
      action.sessionId
    );

    return action;
  }

  /**
   * Executes an authorized action with verification, timeout handling, retries, and idempotency protection.
   */
  public async executeAction(actionId: string): Promise<ActionRecord> {
    const action = this.actions.get(actionId);
    if (!action) {
      throw new Error(`Action '${actionId}' not found.`);
    }

    // Ensure authorization
    if (action.executionState !== 'AUTHORIZED') {
      if (action.executionState === 'COMPLETED') {
        return action;
      }
      throw new Error(`Action '${actionId}' cannot execute in state '${action.executionState}'.`);
    }

    // Idempotency Check: if identical key already succeeded, return stored result
    if (action.idempotencyKey) {
      const cached = this.idempotencyStore.get(action.idempotencyKey);
      if (cached && cached.status === 'SUCCESS') {
        action.executionState = 'COMPLETED';
        action.resultStatus = 'SUCCESS';
        action.result = cached.result;
        action.updatedAt = Date.now();
        action.completedAt = Date.now();
        action.metadata = { ...action.metadata, idempotentReplay: true };
        return action;
      }
    }

    action.executionState = 'RUNNING';
    action.updatedAt = Date.now();
    const execStartTime = Date.now();

    const tool = toolRegistry.getTool(action.tool);
    if (!tool) {
      action.executionState = 'FAILED';
      action.resultStatus = 'FAILED';
      action.error = `Tool '${action.tool}' not found at runtime.`;
      action.completedAt = Date.now();
      return action;
    }

    // Execute with Retry logic (only if safe to retry)
    let rawResult: any = null;
    let execError: any = null;

    const executeOnce = async (): Promise<any> => {
      const toolPromise = tool.execute(action.input, {
        userId: action.userId,
        sessionId: action.sessionId,
        userHonorific: 'aapni',
        userConfirmed: action.confirmationState === 'CONFIRMED',
      });

      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error(`Tool execution timed out after ${tool.timeoutMs}ms`)),
          tool.timeoutMs
        )
      );

      return Promise.race([toolPromise, timeoutPromise]);
    };

    while (action.retryCount <= action.maxRetries) {
      try {
        rawResult = await executeOnce();
        execError = null;
        break;
      } catch (err: any) {
        execError = err;
        const isSafe = RiskClassifier.isSafeToRetry(action.riskLevel, action.isIdempotent);
        if (!isSafe || action.retryCount >= action.maxRetries) {
          break;
        }

        action.retryCount++;
        auditLogger.log(
          'ACTION_RETRY',
          action.userId,
          `action:${actionId}`,
          'PENDING',
          { retryCount: action.retryCount, error: err?.message },
          action.sessionId
        );

        // Exponential backoff
        await new Promise((resolve) => setTimeout(resolve, 50 * Math.pow(2, action.retryCount)));
      }
    }

    action.durationMs = Date.now() - execStartTime;
    action.completedAt = Date.now();
    action.updatedAt = Date.now();

    // Verification: Result must be verified against reality; NEVER convert UNKNOWN to SUCCESS
    const verification = ActionVerifier.verify(action.tool, action.input, rawResult, execError);
    action.resultStatus = verification.status;

    if (verification.status === 'SUCCESS' || verification.status === 'PARTIAL') {
      action.executionState = 'COMPLETED';
      action.result = rawResult;
      action.error = undefined;

      // Store in idempotency cache
      if (action.idempotencyKey) {
        this.idempotencyStore.set(action.idempotencyKey, {
          actionId: action.actionId,
          result: rawResult,
          status: verification.status,
          completedAt: Date.now(),
        });
      }

      auditLogger.log(
        'ACTION_EXECUTED',
        action.userId,
        `action:${actionId}`,
        'SUCCESS',
        {
          tool: action.tool,
          durationMs: action.durationMs,
          status: verification.status,
        },
        action.sessionId
      );
    } else if (verification.status === 'UNKNOWN') {
      action.executionState = 'UNKNOWN';
      action.result = rawResult;
      action.error = verification.explanation;

      auditLogger.log(
        'ACTION_FAILED',
        action.userId,
        `action:${actionId}`,
        'FAILURE',
        {
          tool: action.tool,
          status: 'UNKNOWN',
          error: verification.explanation,
        },
        action.sessionId
      );
    } else {
      action.executionState = 'FAILED';
      action.error = verification.explanation;

      auditLogger.log(
        'ACTION_FAILED',
        action.userId,
        `action:${actionId}`,
        'FAILURE',
        {
          tool: action.tool,
          error: verification.explanation,
        },
        action.sessionId
      );
    }

    return action;
  }

  public getAction(actionId: string): ActionRecord | undefined {
    return this.actions.get(actionId);
  }

  public getPendingActions(userId?: string): ActionRecord[] {
    const list = Array.from(this.actions.values()).filter(
      (a) => a.executionState === 'WAITING' && a.confirmationState === 'PENDING'
    );
    if (userId) {
      return list.filter((a) => a.userId === userId);
    }
    return list;
  }

  public getRecentActions(limit = 20, userId?: string): ActionRecord[] {
    let list = Array.from(this.actions.values());
    if (userId) {
      list = list.filter((a) => a.userId === userId);
    }
    return list.sort((a, b) => b.createdAt - a.createdAt).slice(0, limit);
  }
}

export const actionEngine = ActionEngine.getInstance();
