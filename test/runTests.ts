/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { runSchemaValidationTests } from './unit/schemaValidation.test';
import { runPermissionGuardTests } from './unit/permissionGuard.test';
import { runMemoryEngineTests } from './unit/memoryEngine.test';
import { runVoiceStateMachineTests } from './unit/voiceStateMachine.test';
import { runToolRegistryTests } from './unit/toolRegistry.test';
import { runAuthContextTests } from './unit/authContext.test';
import { runPersonaAndVisualTests } from './unit/personaAndVisual.test';
import { runCognitivePipelineTests } from './unit/cognitivePipeline.test';
import { runActionEngineTests } from './unit/actionEngine.test';
import { runExternalIntegrationsTests } from './unit/externalIntegrations.test';
import { runHolographicDisplayTests } from './unit/holographicDisplay.test';
import { runDeviceBridgeTests } from './unit/deviceBridge.test';

async function runAll() {
  console.log('\n=============================================');
  console.log('  RUPAK Core Production Foundation Test Suite');
  console.log('=============================================\n');

  let total = 0;
  let passed = 0;
  let failed = 0;

  const suites = [
    { name: 'Schema Validation Suite', fn: runSchemaValidationTests },
    { name: 'Permission Guard & Risk Suite', fn: runPermissionGuardTests },
    { name: 'Memory Engine Suite', fn: runMemoryEngineTests },
    { name: 'Voice State Machine Suite', fn: runVoiceStateMachineTests },
    { name: 'Auth & Session Context Suite', fn: runAuthContextTests },
    { name: 'Persona & Visual System Suite', fn: runPersonaAndVisualTests },
    { name: 'Holographic Display & HUD Suite', fn: runHolographicDisplayTests },
  ];

  for (const suite of suites) {
    console.log(`▶ Running ${suite.name}...`);
    const results = suite.fn();
    for (const res of results) {
      total++;
      if (res.passed) {
        passed++;
        console.log(`  ✔ [PASS] ${res.name}`);
      } else {
        failed++;
        console.error(`  ✖ [FAIL] ${res.name}: ${res.error}`);
      }
    }
  }

  // Async suites
  console.log(`▶ Running Tool Registry & Execution Suite (Async)...`);
  const toolResults = await runToolRegistryTests();
  for (const res of toolResults) {
    total++;
    if (res.passed) {
      passed++;
      console.log(`  ✔ [PASS] ${res.name}`);
    } else {
      failed++;
      console.error(`  ✖ [FAIL] ${res.name}: ${res.error}`);
    }
  }

  console.log(`▶ Running Cognitive Pipeline & Behavioral Lock Suite (Async)...`);
  const cognitiveResults = await runCognitivePipelineTests();
  for (const res of cognitiveResults) {
    total++;
    if (res.passed) {
      passed++;
      console.log(`  ✔ [PASS] ${res.name}`);
    } else {
      failed++;
      console.error(`  ✖ [FAIL] ${res.name}: ${res.error}`);
    }
  }

  console.log(`▶ Running Action Engine, Risk & Execution Suite (Async)...`);
  const actionResults = await runActionEngineTests();
  for (const res of actionResults) {
    total++;
    if (res.passed) {
      passed++;
      console.log(`  ✔ [PASS] ${res.name}`);
    } else {
      failed++;
      console.error(`  ✖ [FAIL] ${res.name}: ${res.error}`);
    }
  }

  console.log(`▶ Running Real External Integration Layer Suite (Async)...`);
  const integrationResults = await runExternalIntegrationsTests();
  for (const res of integrationResults) {
    total++;
    if (res.passed) {
      passed++;
      console.log(`  ✔ [PASS] ${res.name}`);
    } else {
      failed++;
      console.error(`  ✖ [FAIL] ${res.name}: ${res.error}`);
    }
  }

  console.log(`▶ Running Device Bridge & Smart OS Control Suite (Async)...`);
  const bridgeResults = await runDeviceBridgeTests();
  for (const res of bridgeResults) {
    total++;
    if (res.passed) {
      passed++;
      console.log(`  ✔ [PASS] ${res.name}`);
    } else {
      failed++;
      console.error(`  ✖ [FAIL] ${res.name}: ${res.error}`);
    }
  }

  console.log('\n---------------------------------------------');
  console.log(`Results: ${passed}/${total} passed (${failed} failed)`);
  console.log('---------------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runAll().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
