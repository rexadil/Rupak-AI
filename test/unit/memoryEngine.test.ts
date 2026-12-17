/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { memoryEngine } from '../../server/memory/memoryEngine';

export function runMemoryEngineTests(): { name: string; passed: boolean; error?: string }[] {
  const results: { name: string; passed: boolean; error?: string }[] = [];

  function test(name: string, fn: () => void) {
    try {
      fn();
      results.push({ name, passed: true });
    } catch (e: any) {
      results.push({ name, passed: false, error: e.message || String(e) });
    }
  }

  const testUser = 'user_unit_test_99';

  test('MemoryEngine: saves and retrieves a structured memory', () => {
    const saved = memoryEngine.saveMemory(testUser, {
      key: 'preferred_greeting',
      category: 'preference',
      content: 'ব্যবহারকারী সকালে "শুভ সকাল" শুনতে পছন্দ করেন।',
      importance: 4,
    });

    if (!saved.id || saved.key !== 'preferred_greeting') {
      throw new Error('Memory not saved properly');
    }

    const fetched = memoryEngine.getMemory(testUser, 'preferred_greeting');
    if (!fetched || fetched.content !== saved.content) {
      throw new Error('Memory get did not match saved content');
    }
  });

  test('MemoryEngine: queries memories with category and keyword filter', () => {
    memoryEngine.saveMemory(testUser, {
      key: 'react_project',
      category: 'project',
      content: 'রূপক প্রজেক্টের ভয়েস ফ্রন্টএন্ড নির্মাণ।',
      importance: 5,
    });

    const matches = memoryEngine.queryMemories(testUser, 'রূপক', 'project');
    if (matches.length === 0 || matches[0].key !== 'react_project') {
      throw new Error('Expected query to find react_project');
    }
  });

  test('MemoryEngine: user-controlled memory deletion', () => {
    const deleted = memoryEngine.deleteMemory(testUser, 'preferred_greeting');
    if (!deleted) throw new Error('Expected delete to return true');

    const shouldBeNull = memoryEngine.getMemory(testUser, 'preferred_greeting');
    if (shouldBeNull !== null) {
      throw new Error('Expected memory to be deleted from memory engine');
    }
  });

  return results;
}
