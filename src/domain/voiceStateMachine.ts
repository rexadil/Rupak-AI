/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { VoiceState } from '../../shared/types/voice';

export type VoiceEvent =
  | { type: 'START_CONNECTING' }
  | { type: 'CONNECTION_ESTABLISHED' }
  | { type: 'START_LISTENING' }
  | { type: 'USER_SPEECH_STARTED' }
  | { type: 'USER_SPEECH_ENDED' }
  | { type: 'MODEL_STARTED_THINKING' }
  | { type: 'MODEL_STARTED_SPEAKING' }
  | { type: 'MODEL_FINISHED_SPEAKING' }
  | { type: 'TOOL_RUNNING_STARTED' }
  | { type: 'WAITING_FOR_APPROVAL' }
  | { type: 'MIC_MUTED' }
  | { type: 'MIC_UNMUTED' }
  | { type: 'USER_INTERRUPTED' }
  | { type: 'CONNECTION_LOST' }
  | { type: 'RECONNECTING_ATTEMPT' }
  | { type: 'RECONNECTED' }
  | { type: 'ERROR_OCCURRED'; error: string }
  | { type: 'PERMISSION_DENIED'; error: string }
  | { type: 'RESET_TO_IDLE' };

export class VoiceStateMachine {
  private currentState: VoiceState = 'IDLE';
  private listeners: Set<(state: VoiceState) => void> = new Set();
  private lastError: string | null = null;

  constructor(initialState: VoiceState = 'IDLE') {
    this.currentState = initialState;
  }

  public getState(): VoiceState {
    return this.currentState;
  }

  public getLastError(): string | null {
    return this.lastError;
  }

  public subscribe(listener: (state: VoiceState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener(this.currentState);
    }
  }

  public setStateDirect(state: VoiceState): void {
    if (this.currentState !== state) {
      this.currentState = state;
      this.notify();
    }
  }

  public transition(event: VoiceEvent): VoiceState {
    const prev = this.currentState;

    switch (event.type) {
      case 'START_CONNECTING':
        this.currentState = 'CONNECTING';
        break;

      case 'CONNECTION_ESTABLISHED':
        // Once connected, if we were connecting or reconnecting, transition to IDLE
        if (this.currentState === 'CONNECTING' || this.currentState === 'RECONNECTING') {
          this.currentState = 'IDLE';
        }
        break;

      case 'START_LISTENING':
      case 'USER_SPEECH_STARTED':
        this.currentState = 'LISTENING';
        break;

      case 'USER_SPEECH_ENDED':
      case 'MODEL_STARTED_THINKING':
        if (
          this.currentState === 'LISTENING' ||
          this.currentState === 'SPEAKING' ||
          this.currentState === 'IDLE' ||
          this.currentState === 'TOOL_RUNNING' ||
          this.currentState === 'WAITING_APPROVAL'
        ) {
          this.currentState = 'THINKING';
        }
        break;

      case 'TOOL_RUNNING_STARTED':
        this.currentState = 'TOOL_RUNNING';
        break;

      case 'WAITING_FOR_APPROVAL':
        this.currentState = 'WAITING_APPROVAL';
        break;

      case 'MIC_MUTED':
        this.currentState = 'MUTED';
        break;

      case 'MIC_UNMUTED':
        if (this.currentState === 'MUTED') {
          this.currentState = 'LISTENING';
        }
        break;

      case 'MODEL_STARTED_SPEAKING':
        this.currentState = 'SPEAKING';
        break;

      case 'MODEL_FINISHED_SPEAKING':
        if (this.currentState === 'SPEAKING') {
          this.currentState = 'IDLE';
        }
        break;

      case 'USER_INTERRUPTED':
        this.currentState = 'INTERRUPTED';
        break;

      case 'CONNECTION_LOST':
      case 'RECONNECTING_ATTEMPT':
        this.currentState = 'RECONNECTING';
        break;

      case 'RECONNECTED':
        this.currentState = 'IDLE';
        break;

      case 'PERMISSION_DENIED':
      case 'ERROR_OCCURRED':
        this.lastError = event.error;
        this.currentState = 'ERROR';
        break;

      case 'RESET_TO_IDLE':
        this.lastError = null;
        this.currentState = 'IDLE';
        break;
    }

    if (prev !== this.currentState) {
      this.notify();
    }

    return this.currentState;
  }
}
