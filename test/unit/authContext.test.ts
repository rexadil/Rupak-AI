/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { authContextManager } from '../../server/security/authContext';

export function runAuthContextTests(): { name: string; passed: boolean; error?: string }[] {
  const results: { name: string; passed: boolean; error?: string }[] = [];

  function test(name: string, fn: () => void) {
    try {
      fn();
      results.push({ name, passed: true });
    } catch (e: any) {
      results.push({ name, passed: false, error: e.message || String(e) });
    }
  }

  test('AuthContext: creates valid session token and validates it', () => {
    const session = authContextManager.createSession('user_test_token');
    if (!session.sessionId || !session.expiresAt) {
      throw new Error('Session creation failed');
    }

    const validated = authContextManager.validateSession(session.sessionId);
    if (!validated || validated.userId !== 'user_test_token') {
      throw new Error('Session validation failed');
    }
  });

  test('AuthContext: updates and retrieves user honorific preference', () => {
    authContextManager.updateUserHonorific('user_test_token', 'tumi');
    const user = authContextManager.getUser('user_test_token');
    if (user.honorificPreference !== 'tumi') {
      throw new Error('Expected honorific preference to be tumi');
    }
  });

  return results;
}
