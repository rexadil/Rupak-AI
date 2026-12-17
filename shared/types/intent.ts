/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Supported typed intent categories for RUPAK cognitive pipeline
 */
export type IntentType =
  | 'CONVERSATION'     // General dialogue, greetings, small talk, check-ins
  | 'INFORMATION'      // Factual questions, concepts, definitions, explanations
  | 'RESEARCH'         // Multi-step inquiry, web search, reading sources, analysis
  | 'CALCULATION'      // Mathematics, unit conversion, geometry, statistics
  | 'MEMORY'           // Recalling, saving, updating, or forgetting user knowledge
  | 'TOOL_ACTION'      // Explicit execution of tools (files, system diagnostics, external tasks)
  | 'SYSTEM_CONTROL'   // Voice volume, model change, session reset, settings
  | 'CLARIFICATION'    // When the user input is ambiguous or requires more details
  | 'UNSUPPORTED';     // Harmful, strictly prohibited, or out-of-bounds requests

export interface IntentClassification {
  intent: IntentType;
  confidence: number; // 0.0 to 1.0
  entities: Record<string, any>;
  suggestedTools: string[];
  requiresClarification: boolean;
  clarificationPromptBn?: string;
  rationale?: string;
}
