/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AuthUser, SecuritySessionToken, UserRole } from '../../shared/types/security';
import { auditLogger } from '../logging/auditLogger';

export class AuthContextManager {
  private static instance: AuthContextManager;
  // Active in-memory session store (can be connected to Firebase Auth verifyIdToken / Firestore)
  private sessions: Map<string, SecuritySessionToken> = new Map();
  private users: Map<string, AuthUser> = new Map();

  private constructor() {
    // Seed default guest/local user for initial development setup
    const defaultUser: AuthUser = {
      uid: 'user_default_local',
      displayName: 'রূপক ব্যবহারকারী',
      role: 'user',
      honorificPreference: 'aapni',
    };
    this.users.set(defaultUser.uid, defaultUser);
  }

  public static getInstance(): AuthContextManager {
    if (!AuthContextManager.instance) {
      AuthContextManager.instance = new AuthContextManager();
    }
    return AuthContextManager.instance;
  }

  public createSession(userId: string, allowedTools: string[] = ['*']): SecuritySessionToken {
    const sessionId = `sess_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const now = Date.now();
    const token: SecuritySessionToken = {
      sessionId,
      userId,
      issuedAt: now,
      expiresAt: now + 24 * 60 * 60 * 1000, // 24 hours
      allowedTools,
    };
    this.sessions.set(sessionId, token);

    auditLogger.log('AUTH_LOGIN', userId, `session:${sessionId}`, 'SUCCESS', {
      issuedAt: now,
      expiresAt: token.expiresAt,
    }, sessionId);

    return token;
  }

  public validateSession(sessionId: string): SecuritySessionToken | null {
    const session = this.sessions.get(sessionId);
    if (!session) return null;
    if (Date.now() > session.expiresAt) {
      this.sessions.delete(sessionId);
      auditLogger.log('SECURITY_VIOLATION', session.userId, `session:${sessionId}`, 'FAILURE', {
        reason: 'Session expired',
      }, sessionId);
      return null;
    }
    return session;
  }

  public getUser(userId: string): AuthUser {
    let user = this.users.get(userId);
    if (!user) {
      user = {
        uid: userId,
        role: 'user',
        honorificPreference: 'aapni',
      };
      this.users.set(userId, user);
    }
    return user;
  }

  public updateUserHonorific(userId: string, honorific: 'aapni' | 'tumi'): void {
    const user = this.getUser(userId);
    user.honorificPreference = honorific;
    this.users.set(userId, user);
  }
}

export const authContextManager = AuthContextManager.getInstance();
