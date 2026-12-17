/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ActionExecutionPlan,
  ActionPlanStep,
  ActionRecord,
} from '../../shared/types/action';
import { actionEngine } from './actionEngine';
import { auditLogger } from '../logging/auditLogger';

export class ActionQueue {
  private static instance: ActionQueue;
  private plans: Map<string, ActionExecutionPlan> = new Map();

  private constructor() {}

  public static getInstance(): ActionQueue {
    if (!ActionQueue.instance) {
      ActionQueue.instance = new ActionQueue();
    }
    return ActionQueue.instance;
  }

  public resetState(): void {
    this.plans.clear();
  }

  /**
   * Creates a structured multi-step execution plan with dependency tracking.
   */
  public createPlan(params: {
    goal: string;
    userId: string;
    sessionId: string;
    steps: Array<{
      stepId: string;
      tool: string;
      input: Record<string, any>;
      dependsOn?: string[];
      isIdempotent?: boolean;
    }>;
  }): ActionExecutionPlan {
    const planId = `plan_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    const planSteps: ActionPlanStep[] = params.steps.map((s) => ({
      stepId: s.stepId,
      actionId: '', // Populated upon step creation
      tool: s.tool,
      input: s.input,
      dependsOn: s.dependsOn || [],
      riskLevel: 'READ_ONLY',
      executionState: 'PENDING',
    }));

    const plan: ActionExecutionPlan = {
      planId,
      goal: params.goal,
      userId: params.userId,
      sessionId: params.sessionId,
      steps: planSteps,
      currentStepIndex: 0,
      status: 'PENDING',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    this.plans.set(planId, plan);
    return plan;
  }

  /**
   * Executes the next eligible steps in the plan.
   * If a step fails, dependent steps are CANCELLED to prevent cascade damage.
   */
  public async processPlan(planId: string): Promise<ActionExecutionPlan> {
    const plan = this.plans.get(planId);
    if (!plan) {
      throw new Error(`Plan '${planId}' not found.`);
    }

    if (plan.status === 'COMPLETED' || plan.status === 'FAILED' || plan.status === 'CANCELLED') {
      return plan;
    }

    plan.status = 'RUNNING';
    plan.updatedAt = Date.now();

    for (let i = 0; i < plan.steps.length; i++) {
      const step = plan.steps[i];

      // Skip already completed, cancelled or failed steps
      if (
        step.executionState === 'COMPLETED' ||
        step.executionState === 'CANCELLED' ||
        step.executionState === 'FAILED'
      ) {
        continue;
      }

      // 1. Verify Dependencies
      if (step.dependsOn && step.dependsOn.length > 0) {
        const failedPrereq = plan.steps.find(
          (s) =>
            step.dependsOn!.includes(s.stepId) &&
            (s.executionState === 'FAILED' ||
              s.executionState === 'CANCELLED' ||
              s.executionState === 'UNKNOWN')
        );

        if (failedPrereq) {
          step.executionState = 'CANCELLED';
          step.error = `Prerequisite step '${failedPrereq.stepId}' did not succeed (${failedPrereq.executionState}). Downstream step cancelled for safety.`;
          continue;
        }

        const unfinishedPrereq = plan.steps.find(
          (s) =>
            step.dependsOn!.includes(s.stepId) &&
            s.executionState !== 'COMPLETED'
        );

        if (unfinishedPrereq) {
          // Wait for prerequisite step
          break;
        }
      }

      // 2. Initialize or Check Action
      let action: ActionRecord;
      if (!step.actionId) {
        action = await actionEngine.createAction({
          tool: step.tool,
          input: step.input,
          userId: plan.userId,
          sessionId: plan.sessionId,
        });
        step.actionId = action.actionId;
        step.riskLevel = action.riskLevel;
        step.executionState = action.executionState;
      } else {
        action = actionEngine.getAction(step.actionId)!;
        step.executionState = action.executionState;
      }

      // 3. Handle Permission / Approval boundaries
      if (action.executionState === 'WAITING') {
        // Plan must wait for explicit user confirmation before executing this consequential step
        plan.status = 'RUNNING';
        step.executionState = 'WAITING';
        return plan;
      }

      if (action.executionState === 'AUTHORIZED') {
        action = await actionEngine.executeAction(action.actionId);
        step.executionState = action.executionState;
        step.resultStatus = action.resultStatus;
        step.result = action.result;
        step.error = action.error;
      }

      // 4. Handle Failure in Step
      if (step.executionState === 'FAILED' || step.executionState === 'UNKNOWN') {
        // Cancel all downstream steps that depend on this step
        for (let j = i + 1; j < plan.steps.length; j++) {
          const downstream = plan.steps[j];
          if (downstream.dependsOn?.includes(step.stepId)) {
            downstream.executionState = 'CANCELLED';
            downstream.error = `Cancelled because prerequisite step '${step.stepId}' failed.`;
          }
        }
        plan.status = 'FAILED';
        plan.updatedAt = Date.now();
        return plan;
      }
    }

    // Check if all steps completed
    const allDone = plan.steps.every(
      (s) => s.executionState === 'COMPLETED' || s.executionState === 'CANCELLED'
    );
    const anyFailed = plan.steps.some((s) => s.executionState === 'FAILED');

    if (anyFailed) {
      plan.status = 'FAILED';
    } else if (allDone) {
      plan.status = 'COMPLETED';
    }

    plan.updatedAt = Date.now();
    return plan;
  }

  /**
   * Cancels an entire plan and revokes any pending actions.
   */
  public cancelPlan(planId: string, reason = 'Plan cancelled by user'): ActionExecutionPlan {
    const plan = this.plans.get(planId);
    if (!plan) {
      throw new Error(`Plan '${planId}' not found.`);
    }

    for (const step of plan.steps) {
      if (step.executionState === 'PENDING' || step.executionState === 'WAITING') {
        step.executionState = 'CANCELLED';
        step.error = reason;
        if (step.actionId) {
          try {
            actionEngine.rejectAction(step.actionId, reason);
          } catch (e) {}
        }
      }
    }

    plan.status = 'CANCELLED';
    plan.updatedAt = Date.now();

    auditLogger.log(
      'ACTION_CANCELLED',
      plan.userId,
      `plan:${planId}`,
      'DENIED',
      { reason },
      plan.sessionId
    );

    return plan;
  }

  public getPlan(planId: string): ActionExecutionPlan | undefined {
    return this.plans.get(planId);
  }
}

export const actionQueue = ActionQueue.getInstance();
