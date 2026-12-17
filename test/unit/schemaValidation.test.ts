/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  GetCurrentTimeSchema,
  SaveMemorySchema,
  QueryMemorySchema,
  DeleteMemorySchema,
} from '../../shared/schemas/toolSchemas';

export function runSchemaValidationTests(): { name: string; passed: boolean; error?: string }[] {
  const results: { name: string; passed: boolean; error?: string }[] = [];

  function test(name: string, fn: () => void) {
    try {
      fn();
      results.push({ name, passed: true });
    } catch (e: any) {
      results.push({ name, passed: false, error: e.message || String(e) });
    }
  }

  test('GetCurrentTimeSchema: parses valid timezone', () => {
    const valid = GetCurrentTimeSchema.parse({ timezone: 'Asia/Dhaka' });
    if (valid.timezone !== 'Asia/Dhaka') throw new Error('Expected timezone Asia/Dhaka');
  });

  test('SaveMemorySchema: rejects missing required fields', () => {
    let failed = false;
    try {
      SaveMemorySchema.parse({ key: 'test_key' }); // missing category & content
    } catch {
      failed = true;
    }
    if (!failed) throw new Error('Expected validation failure on missing fields');
  });

  test('SaveMemorySchema: parses valid memory data and enforces importance range 1-5', () => {
    const valid = SaveMemorySchema.parse({
      key: 'user_preferred_drink',
      category: 'preference',
      content: 'ব্যবহারকারী লিকার চা পছন্দ করেন।',
      importance: 4,
    });
    if (valid.importance !== 4) throw new Error('Expected importance 4');

    let outOfBoundsFailed = false;
    try {
      SaveMemorySchema.parse({
        key: 'invalid_importance',
        category: 'preference',
        content: 'test',
        importance: 10, // out of range
      });
    } catch {
      outOfBoundsFailed = true;
    }
    if (!outOfBoundsFailed) throw new Error('Expected failure for importance > 5');
  });

  test('DeleteMemorySchema: requires non-empty key', () => {
    let failed = false;
    try {
      DeleteMemorySchema.parse({ key: '' });
    } catch {
      failed = true;
    }
    if (!failed) throw new Error('Expected failure on empty key');
  });

  return results;
}
