/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ToolDefinition,
  ToolExecutionContext,
  ToolCallResult,
  ToolRiskLevel,
} from '../../shared/types/tools';
import { PermissionGuard } from '../security/permissionGuard';
import { auditLogger } from '../logging/auditLogger';

export class ToolRegistry {
  private static instance: ToolRegistry;
  private tools: Map<string, ToolDefinition> = new Map();

  private constructor() {}

  public static getInstance(): ToolRegistry {
    if (!ToolRegistry.instance) {
      ToolRegistry.instance = new ToolRegistry();
    }
    return ToolRegistry.instance;
  }

  public registerTool(tool: ToolDefinition): void {
    if (this.tools.has(tool.name)) {
      console.warn(`[ToolRegistry] Overwriting tool: ${tool.name}`);
    }
    this.tools.set(tool.name, tool);
  }

  public getTool(name: string): ToolDefinition | undefined {
    return this.tools.get(name);
  }

  public getAllTools(): ToolDefinition[] {
    return Array.from(this.tools.values());
  }

  public getGeminiFunctionDeclarations(): any[] {
    return this.getAllTools()
      .filter((tool) => tool.riskLevel !== 'RESTRICTED')
      .map((tool) => ({
        name: tool.name,
        description: `${tool.descriptionBn} (${tool.descriptionEn})`,
        parameters: {
          type: tool.parameters.type,
          properties: tool.parameters.properties,
          required: tool.parameters.required,
        },
      }));
  }

  public async executeTool(
    name: string,
    args: Record<string, any>,
    context: ToolExecutionContext
  ): Promise<ToolCallResult> {
    const startTime = Date.now();
    const callId = `call_${startTime}_${Math.random().toString(36).substring(2, 7)}`;
    const tool = this.tools.get(name);

    if (!tool) {
      auditLogger.log(
        'TOOL_FAILED',
        context.userId,
        `tool:${name}`,
        'FAILURE',
        { error: 'Tool not found' },
        context.sessionId
      );

      return {
        callId,
        toolName: name,
        success: false,
        error: `Tool '${name}' is not registered in the system.`,
        durationMs: Date.now() - startTime,
        completedAt: Date.now(),
        validated: false,
      };
    }

    // 1. Input Schema Validation (Zod)
    let validatedArgs = args;
    if (tool.inputSchema) {
      try {
        validatedArgs = tool.inputSchema.parse(args);
      } catch (validationErr: any) {
        const errorMsg = `Input schema validation failed: ${validationErr?.message || 'Invalid parameters'}`;
        auditLogger.log(
          'TOOL_FAILED',
          context.userId,
          `tool:${name}`,
          'FAILURE',
          { args, error: errorMsg },
          context.sessionId
        );

        return {
          callId,
          toolName: name,
          success: false,
          error: errorMsg,
          durationMs: Date.now() - startTime,
          completedAt: Date.now(),
          validated: false,
        };
      }
    }

    // 2. Permission and Risk Authorization check
    const authResult = PermissionGuard.evaluate(tool, context, validatedArgs);
    if (!authResult.allowed) {
      auditLogger.log(
        'TOOL_FAILED',
        context.userId,
        `tool:${name}`,
        'DENIED',
        { reason: authResult.reason, requiresApproval: authResult.requiresApproval },
        context.sessionId
      );

      return {
        callId,
        toolName: name,
        success: false,
        error: authResult.reasonBn || authResult.reason || 'Permission denied',
        durationMs: Date.now() - startTime,
        completedAt: Date.now(),
        validated: false,
      };
    }

    // 3. Execution with Timeout & Retry Strategy
    const executeAttempt = async (): Promise<any> => {
      const executePromise = tool.execute(validatedArgs, context);
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error(`Tool execution timed out after ${tool.timeoutMs}ms`)),
          tool.timeoutMs
        )
      );
      return Promise.race([executePromise, timeoutPromise]);
    };

    let rawResult: any;
    let executionError: any = null;

    try {
      rawResult = await executeAttempt();
    } catch (err: any) {
      executionError = err;

      // Check failure behavior: RETRY_ONCE if safe
      if (tool.failureBehavior === 'RETRY_ONCE' && !context.retryCount) {
        try {
          context.retryCount = 1;
          rawResult = await executeAttempt();
          executionError = null;
        } catch (retryErr: any) {
          executionError = retryErr;
        }
      }
    }

    const durationMs = Date.now() - startTime;

    if (executionError) {
      const errorMessage = executionError?.message || String(executionError);
      auditLogger.log(
        'TOOL_FAILED',
        context.userId,
        `tool:${name}`,
        'FAILURE',
        { args: validatedArgs, error: errorMessage, durationMs },
        context.sessionId
      );

      return {
        callId,
        toolName: name,
        success: false,
        error: errorMessage,
        durationMs,
        completedAt: Date.now(),
        validated: false,
      };
    }

    // 4. Output Schema Validation
    let isValidOutput = true;
    if (tool.outputSchema) {
      try {
        tool.outputSchema.parse(rawResult);
      } catch (outErr: any) {
        console.warn(`[ToolRegistry] Tool '${name}' output schema validation warning:`, outErr);
        isValidOutput = false;
      }
    }

    // 5. Structured Audit Logging
    const auditRequirement = tool.auditRequirement || tool.auditBehavior || 'ALWAYS';
    if (auditRequirement === 'ALWAYS') {
      auditLogger.log(
        'TOOL_CALLED',
        context.userId,
        `tool:${name}`,
        'SUCCESS',
        {
          riskLevel: tool.riskLevel,
          durationMs,
          validated: isValidOutput,
        },
        context.sessionId
      );
    }

    return {
      callId,
      toolName: name,
      success: true,
      result: rawResult,
      durationMs,
      completedAt: Date.now(),
      validated: isValidOutput,
    };
  }
}

export const toolRegistry = ToolRegistry.getInstance();
