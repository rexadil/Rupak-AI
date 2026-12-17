/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { VoiceStateMachine } from '../../src/domain/voiceStateMachine';

export function runVoiceStateMachineTests(): { name: string; passed: boolean; error?: string }[] {
  const results: { name: string; passed: boolean; error?: string }[] = [];

  function test(name: string, fn: () => void) {
    try {
      fn();
      results.push({ name, passed: true });
    } catch (e: any) {
      results.push({ name, passed: false, error: e.message || String(e) });
    }
  }

  test('VoiceStateMachine: initial state is IDLE', () => {
    const sm = new VoiceStateMachine();
    if (sm.getState() !== 'IDLE') throw new Error('Expected initial state IDLE');
  });

  test('VoiceStateMachine: standard speech turn cycle IDLE -> LISTENING -> THINKING -> SPEAKING -> IDLE', () => {
    const sm = new VoiceStateMachine();

    sm.transition({ type: 'START_LISTENING' });
    if (sm.getState() !== 'LISTENING') throw new Error('Expected LISTENING state');

    sm.transition({ type: 'MODEL_STARTED_THINKING' });
    if (sm.getState() !== 'THINKING') throw new Error('Expected THINKING state');

    sm.transition({ type: 'MODEL_STARTED_SPEAKING' });
    if (sm.getState() !== 'SPEAKING') throw new Error('Expected SPEAKING state');

    sm.transition({ type: 'MODEL_FINISHED_SPEAKING' });
    if (sm.getState() !== 'IDLE') throw new Error('Expected IDLE state after turn completes');
  });

  test('VoiceStateMachine: barge-in / user interruption handling', () => {
    const sm = new VoiceStateMachine();
    sm.transition({ type: 'MODEL_STARTED_SPEAKING' });
    if (sm.getState() !== 'SPEAKING') throw new Error('Expected SPEAKING state');

    sm.transition({ type: 'USER_INTERRUPTED' });
    if (sm.getState() !== 'INTERRUPTED') throw new Error('Expected INTERRUPTED state');
  });

  test('VoiceStateMachine: error state handling and recovery', () => {
    const sm = new VoiceStateMachine();
    sm.transition({ type: 'ERROR_OCCURRED', error: 'Network timeout' });
    if (sm.getState() !== 'ERROR') throw new Error('Expected ERROR state');
    if (sm.getLastError() !== 'Network timeout') throw new Error('Expected error message to be recorded');

    sm.transition({ type: 'RESET_TO_IDLE' });
    if (sm.getState() !== 'IDLE') throw new Error('Expected IDLE state after reset');
  });

  test('VoiceStateMachine: connection loss and recovery', () => {
    const sm = new VoiceStateMachine();
    sm.transition({ type: 'CONNECTION_LOST' });
    if (sm.getState() !== 'RECONNECTING') throw new Error('Expected RECONNECTING state');

    sm.transition({ type: 'RECONNECTED' });
    if (sm.getState() !== 'IDLE') throw new Error('Expected IDLE state after reconnected');
  });

  return results;
}
