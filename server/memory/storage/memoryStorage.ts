/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'fs';
import path from 'path';
import { MemoryRecord, MemoryScope } from '../../../shared/types/memory';

export interface IMemoryStorageAdapter {
  loadMemories(userId: string): Promise<MemoryRecord[]>;
  saveMemories(userId: string, records: MemoryRecord[]): Promise<void>;
  deleteMemory(userId: string, memoryId: string): Promise<boolean>;
  clearScope(userId: string, scope: MemoryScope, projectId?: string): Promise<number>;
  getStorageType(): string;
  isCloud(): boolean;
  getStorageStatus(): {
    type: string;
    isPersistent: boolean;
    location: string;
    details: string;
  };
}

/**
 * Real durable file-backed persistence.
 * Uses atomic file operations (write-to-tmp then atomic rename) to guarantee no corruption.
 * Enforces strict per-user/tenant directory separation.
 */
export class FileMemoryStore implements IMemoryStorageAdapter {
  private baseDir: string;

  constructor(customBaseDir?: string) {
    this.baseDir = customBaseDir || path.join(process.cwd(), 'data', 'memories');
    this.ensureDirSync();
  }

  private ensureDirSync(): void {
    try {
      if (!fs.existsSync(this.baseDir)) {
        fs.mkdirSync(this.baseDir, { recursive: true });
      }
    } catch (err) {
      console.error('[FileMemoryStore] Error creating memories data directory:', err);
    }
  }

  private getUserFilePath(userId: string): string {
    // Sanitize userId to prevent path traversal
    const safeUserId = userId.replace(/[^a-zA-Z0-9_\-]/g, '_');
    return path.join(this.baseDir, `${safeUserId}.json`);
  }

  public async loadMemories(userId: string): Promise<MemoryRecord[]> {
    const filePath = this.getUserFilePath(userId);
    try {
      if (!fs.existsSync(filePath)) {
        return [];
      }
      const data = await fs.promises.readFile(filePath, 'utf-8');
      if (!data.trim()) return [];
      const parsed = JSON.parse(data) as MemoryRecord[];
      return Array.isArray(parsed) ? parsed : [];
    } catch (err: any) {
      console.error(`[FileMemoryStore] Failed reading memories for user ${userId}:`, err);
      return [];
    }
  }

  public async saveMemories(userId: string, records: MemoryRecord[]): Promise<void> {
    const filePath = this.getUserFilePath(userId);
    const tmpPath = `${filePath}.tmp.${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    try {
      const serialized = JSON.stringify(records, null, 2);
      await fs.promises.writeFile(tmpPath, serialized, 'utf-8');
      await fs.promises.rename(tmpPath, filePath);
    } catch (err: any) {
      console.error(`[FileMemoryStore] Failed saving memories for user ${userId}:`, err);
      // Clean up tmp file if write succeeded but rename failed
      if (fs.existsSync(tmpPath)) {
        await fs.promises.unlink(tmpPath).catch(() => {});
      }
      throw err;
    }
  }

  public async deleteMemory(userId: string, memoryId: string): Promise<boolean> {
    const records = await this.loadMemories(userId);
    const initialLen = records.length;
    const filtered = records.filter((r) => r.id !== memoryId && r.key !== memoryId);
    if (filtered.length !== initialLen) {
      await this.saveMemories(userId, filtered);
      return true;
    }
    return false;
  }

  public async clearScope(userId: string, scope: MemoryScope, projectId?: string): Promise<number> {
    const records = await this.loadMemories(userId);
    const remaining = records.filter((r) => {
      if (r.scope !== scope) return true;
      if (projectId && r.metadata?.projectId && r.metadata.projectId !== projectId) {
        return true;
      }
      return false;
    });

    const removedCount = records.length - remaining.length;
    if (removedCount > 0) {
      await this.saveMemories(userId, remaining);
    }
    return removedCount;
  }

  public getStorageType(): string {
    return 'DURABLE_FILESYSTEM_JSON';
  }

  public isCloud(): boolean {
    return false;
  }

  public getStorageStatus() {
    return {
      type: this.getStorageType(),
      isPersistent: true,
      location: this.baseDir,
      details: 'Atomic filesystem JSON persistence active. Changes persist across application restarts.',
    };
  }
}
