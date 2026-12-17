/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { actionEngine } from '../../server/action/actionEngine';
import { actionQueue } from '../../server/action/actionQueue';
import { ConfirmationEngine } from '../../server/action/confirmationEngine';
import { RiskClassifier } from '../../server/action/riskClassifier';
import { ActionVerifier } from '../../server/action/actionVerifier';
import { toolRegistry } from '../../server/tools/toolRegistry';
import { registerSystemTools } from '../../server/tools/systemTools';
import { auditLogger } from '../../server/logging/auditLogger';

export interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

export async function runActionEngineTests(): Promise<TestResult[]> {
  const results: TestResult[] = [];

  const assert = (condition: boolean, msg: string) => {
    if (!condition) throw new Error(msg);
  };

  // Ensure system tools are registered
  registerSystemTools();

  // Test 1: Risk Classification Policy
  try {
    const timeTool = toolRegistry.getTool('get_current_time_and_date')!;
    const deleteTool = toolRegistry.getTool('delete_user_memory')!;
    const sendMsgTool = toolRegistry.getTool('send_external_message')!;

    const timeRisk = RiskClassifier.classify(timeTool, {});
    assert(timeRisk === 'READ_ONLY', `Expected READ_ONLY for time, got ${timeRisk}`);

    const deleteRisk = RiskClassifier.classify(deleteTool, { key: 'test_key' });
    assert(deleteRisk === 'APPROVAL_REQUIRED', `Expected APPROVAL_REQUIRED for delete_user_memory, got ${deleteRisk}`);

    const msgRisk = RiskClassifier.classify(sendMsgTool, { recipient: 'user1', message: 'hello' });
    assert(msgRisk === 'APPROVAL_REQUIRED', `Expected APPROVAL_REQUIRED for send_external_message, got ${msgRisk}`);

    const injectedRisk = RiskClassifier.classify(timeTool, { timezone: 'rm -rf /' });
    assert(injectedRisk === 'RESTRICTED', `Expected RESTRICTED for rm -rf injection, got ${injectedRisk}`);

    results.push({ name: 'Action Engine: Risk Classification Policy', passed: true });
  } catch (err: any) {
    results.push({ name: 'Action Engine: Risk Classification Policy', passed: false, error: err?.message });
  }

  // Test 2: Approval-Required Actions & Confirmation State
  try {
    actionEngine.resetState();
    const action = await actionEngine.createAction({
      tool: 'delete_user_memory',
      input: { key: 'user_phone_number' },
      userId: 'user_action_test',
      sessionId: 'sess_action_1',
    });

    assert(action.riskLevel === 'APPROVAL_REQUIRED', 'Risk level should be APPROVAL_REQUIRED');
    assert(action.permissionState === 'REQUIRES_CONFIRMATION', 'Permission state must be REQUIRES_CONFIRMATION');
    assert(action.confirmationState === 'PENDING', 'Confirmation state must be PENDING');
    assert(action.executionState === 'WAITING', 'Execution state must be WAITING');
    assert(!!action.confirmationToken, 'Confirmation token must be generated');

    results.push({ name: 'Action Engine: Approval-Required Actions & Confirmation State', passed: true });
  } catch (err: any) {
    results.push({ name: 'Action Engine: Approval-Required Actions & Confirmation State', passed: false, error: err?.message });
  }

  // Test 3: Confirmation Binding & Validation (Valid Path)
  try {
    actionEngine.resetState();
    const action = await actionEngine.createAction({
      tool: 'calculate_expression',
      input: { expression: '25 * 4' },
      userId: 'user_action_test',
      sessionId: 'sess_action_1',
    });

    assert(action.executionState === 'AUTHORIZED', 'READ_ONLY tool should be immediately AUTHORIZED');
    const executed = await actionEngine.executeAction(action.actionId);
    assert(executed.executionState === 'COMPLETED', 'Action should execute to COMPLETED');
    assert(executed.resultStatus === 'SUCCESS', 'Result status should be SUCCESS');
    assert(executed.result.result === 100, 'Calculation should equal 100');

    results.push({ name: 'Action Engine: Execution of Authorized Actions', passed: true });
  } catch (err: any) {
    results.push({ name: 'Action Engine: Execution of Authorized Actions', passed: false, error: err?.message });
  }

  // Test 4: Duplicate Prevention & Token Single-Use (Anti-Reuse)
  try {
    actionEngine.resetState();
    const action = await actionEngine.createAction({
      tool: 'delete_user_memory',
      input: { key: 'sample_pref' },
      userId: 'user_token_test',
      sessionId: 'sess_token_1',
    });

    const token = action.confirmationToken!;
    // First confirmation attempt
    await actionEngine.confirmAction(action.actionId, token, 'user_token_test', 'sess_token_1');

    // Second confirmation attempt with same token must fail
    let duplicateFailed = false;
    try {
      await actionEngine.confirmAction(action.actionId, token, 'user_token_test', 'sess_token_1');
    } catch (e: any) {
      duplicateFailed = true;
    }
    assert(duplicateFailed, 'Token reuse or duplicate confirmation must be rejected');

    results.push({ name: 'Action Engine: Duplicate Prevention & Token Single-Use', passed: true });
  } catch (err: any) {
    results.push({ name: 'Action Engine: Duplicate Prevention & Token Single-Use', passed: false, error: err?.message });
  }

  // Test 5: Idempotency Protection
  try {
    actionEngine.resetState();
    const key = `idem_${Date.now()}`;
    const action1 = await actionEngine.createAction({
      tool: 'calculate_expression',
      input: { expression: '12 + 8' },
      userId: 'user_idem_test',
      sessionId: 'sess_idem_1',
      idempotencyKey: key,
      isIdempotent: true,
    });
    await actionEngine.executeAction(action1.actionId);

    // Second call with same idempotency key
    const action2 = await actionEngine.createAction({
      tool: 'calculate_expression',
      input: { expression: '12 + 8' },
      userId: 'user_idem_test',
      sessionId: 'sess_idem_1',
      idempotencyKey: key,
      isIdempotent: true,
    });
    const replayed = await actionEngine.executeAction(action2.actionId);

    assert(replayed.executionState === 'COMPLETED', 'Idempotent replay should be COMPLETED');
    assert(replayed.metadata?.idempotentReplay === true, 'Replay should be marked as idempotent');
    assert(replayed.result.result === 20, 'Result must match original execution');

    results.push({ name: 'Action Engine: Idempotency Protection', passed: true });
  } catch (err: any) {
    results.push({ name: 'Action Engine: Idempotency Protection', passed: false, error: err?.message });
  }

  // Test 6: Cross-User Isolation (Anti-Spoofing)
  try {
    actionEngine.resetState();
    const action = await actionEngine.createAction({
      tool: 'delete_user_memory',
      input: { key: 'secret_fact' },
      userId: 'user_alice',
      sessionId: 'sess_alice',
    });

    // Bob attempts to confirm Alice's action
    const bobAttempt = await actionEngine.confirmAction(
      action.actionId,
      action.confirmationToken!,
      'user_bob',
      'sess_bob'
    );

    assert(bobAttempt.executionState === 'FAILED', 'Cross-user confirmation must fail');
    assert(bobAttempt.confirmationState === 'REJECTED', 'Confirmation state must be REJECTED');

    results.push({ name: 'Action Engine: Cross-User & Session Isolation', passed: true });
  } catch (err: any) {
    results.push({ name: 'Action Engine: Cross-User & Session Isolation', passed: false, error: err?.message });
  }

  // Test 7: Action Substitution Prevention (Input Hash Verification)
  try {
    actionEngine.resetState();
    const action = await actionEngine.createAction({
      tool: 'delete_user_memory',
      input: { key: 'benign_key' },
      userId: 'user_tamper_test',
      sessionId: 'sess_tamper_1',
    });

    // Attacker modifies action input after token generation
    action.input = { key: 'critical_system_file' };
    action.inputHash = ConfirmationEngine.hashInput(action.input);

    let tamperRejected = false;
    try {
      const res = await actionEngine.confirmAction(
        action.actionId,
        action.confirmationToken!,
        'user_tamper_test',
        'sess_tamper_1'
      );
      if (res.executionState === 'FAILED') tamperRejected = true;
    } catch (e) {
      tamperRejected = true;
    }
    assert(tamperRejected, 'Modified inputs after confirmation token creation must be rejected');

    results.push({ name: 'Action Engine: Action Substitution & Parameter Tampering Prevention', passed: true });
  } catch (err: any) {
    results.push({ name: 'Action Engine: Action Substitution & Parameter Tampering Prevention', passed: false, error: err?.message });
  }

  // Test 8: Result Verification & Never Convert UNKNOWN to SUCCESS
  try {
    const unknownOutcome = ActionVerifier.verify(
      'some_tool',
      {},
      null,
      new Error('Socket hang up econnreset connection timed out')
    );
    assert(unknownOutcome.status === 'UNKNOWN', `Expected UNKNOWN, got ${unknownOutcome.status}`);
    assert(unknownOutcome.verified === false, 'Verified must be false for UNKNOWN');

    const verifiedOutcome = ActionVerifier.verify(
      'calculate_expression',
      {},
      { result: 42, success: true }
    );
    assert(verifiedOutcome.status === 'SUCCESS', `Expected SUCCESS, got ${verifiedOutcome.status}`);

    results.push({ name: 'Action Engine: Result Verification (Never Convert UNKNOWN to SUCCESS)', passed: true });
  } catch (err: any) {
    results.push({ name: 'Action Engine: Result Verification (Never Convert UNKNOWN to SUCCESS)', passed: false, error: err?.message });
  }

  // Test 9: No Mock Success & Fake Integration Refusal
  try {
    actionEngine.resetState();
    // send_external_message has no webhook configured in test env -> must throw and fail, NEVER mock success
    const msgAction = await actionEngine.createAction({
      tool: 'send_external_message',
      input: { recipient: 'target_chat', message: 'Notice', channel: 'webhook' },
      userId: 'user_real_test',
      sessionId: 'sess_real_1',
    });

    // Confirm it
    const confirmed = await actionEngine.confirmAction(
      msgAction.actionId,
      msgAction.confirmationToken!,
      'user_real_test',
      'sess_real_1'
    );

    assert(confirmed.executionState === 'FAILED', 'Action must be FAILED when integration is unconfigured');
    assert(confirmed.resultStatus === 'FAILED', 'Result status must be FAILED, never SUCCESS');
    assert(
      Boolean(confirmed.error?.includes('INTEGRATION_UNAVAILABLE') || confirmed.error?.includes('কনফিগার করা নেই')),
      `Error must specify integration unavailable, got: ${confirmed.error}`
    );

    results.push({ name: 'Action Engine: Fake-Success Prevention & Real Integration Check', passed: true });
  } catch (err: any) {
    results.push({ name: 'Action Engine: Fake-Success Prevention & Real Integration Check', passed: false, error: err?.message });
  }

  // Test 10: Action Cancellation
  try {
    actionEngine.resetState();
    const action = await actionEngine.createAction({
      tool: 'delete_user_memory',
      input: { key: 'cancel_me' },
      userId: 'user_cancel_test',
      sessionId: 'sess_cancel_1',
    });

    const cancelled = actionEngine.rejectAction(action.actionId, 'User changed mind');
    assert(cancelled.executionState === 'CANCELLED', 'Action execution state must be CANCELLED');
    assert(cancelled.confirmationState === 'REJECTED', 'Confirmation state must be REJECTED');

    results.push({ name: 'Action Engine: Explicit Action Cancellation', passed: true });
  } catch (err: any) {
    results.push({ name: 'Action Engine: Explicit Action Cancellation', passed: false, error: err?.message });
  }

  // Test 11: Multi-Step Plan Dependency Handling & Cascade Abort
  try {
    actionQueue.resetState();
    actionEngine.resetState();

    const plan = actionQueue.createPlan({
      goal: 'Sequential calculation with dependent destructive step',
      userId: 'user_plan_test',
      sessionId: 'sess_plan_1',
      steps: [
        {
          stepId: 'step_1',
          tool: 'calculate_expression',
          input: { expression: '10 / 0' }, // Will fail (division by zero)
        },
        {
          stepId: 'step_2',
          tool: 'calculate_expression',
          input: { expression: '5 * 2' },
          dependsOn: ['step_1'],
        },
      ],
    });

    const processed = await actionQueue.processPlan(plan.planId);
    assert(processed.status === 'FAILED', 'Plan status must be FAILED');
    const step2 = processed.steps.find((s) => s.stepId === 'step_2')!;
    assert(step2.executionState === 'CANCELLED', 'Dependent Step 2 must be CANCELLED when Step 1 fails');

    results.push({ name: 'Action Engine: Multi-Step Plans & Cascade Failure Prevention', passed: true });
  } catch (err: any) {
    results.push({ name: 'Action Engine: Multi-Step Plans & Cascade Failure Prevention', passed: false, error: err?.message });
  }

  // Test 12: Audit Integrity
  try {
    const recentLogs = auditLogger.getRecentLogs(10, 'user_action_test');
    const hasActionLog = recentLogs.some(
      (l) => l.action.startsWith('ACTION_') || l.action === 'TOOL_CALLED'
    );
    assert(hasActionLog, 'Audit logs must capture Action Engine lifecycle events');

    results.push({ name: 'Action Engine: Audit Integrity & Observability', passed: true });
  } catch (err: any) {
    results.push({ name: 'Action Engine: Audit Integrity & Observability', passed: false, error: err?.message });
  }

  return results;
}
