/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'fs';
import path from 'path';
import { IntegrationAdapter } from './adapterInterface';
import {
  IntegrationCategory,
  IntegrationAuthMethod,
  IntegrationContext,
  IntegrationResult,
} from '../../../shared/types/integration';
import { ResultVerifier } from '../verification/resultVerifier';

export interface FileOperationArgs {
  action: 'list' | 'read' | 'write' | 'delete' | 'search';
  filename?: string;
  content?: string;
  query?: string;
}

export class FilesAdapter implements IntegrationAdapter<FileOperationArgs, any> {
  public readonly integrationId = 'integration:files';
  public readonly category: IntegrationCategory = 'FILES';
  public readonly providerId = 'sandboxed_fs';
  public readonly displayNameBn = 'ফাইল ও ডকুমেন্ট ম্যানেজমেন্ট';
  public readonly displayNameEn = 'Sandboxed Secure Filesystem';
  public readonly authMethod: IntegrationAuthMethod = 'LOCAL_SYSTEM';
  public readonly defaultTimeoutMs = 3000;
  public readonly supportedOperations = ['list', 'read', 'write', 'delete', 'search'];
  public readonly requiredPermissions = ['READ_ONLY', 'APPROVAL_REQUIRED'];

  private baseDir: string;

  constructor(customBaseDir?: string) {
    this.baseDir = customBaseDir || path.resolve(process.cwd(), 'data/user_files');
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
  }

  public isConfigured(): boolean {
    return true; // Local sandboxed storage is always available
  }

  public getMissingCredentials(): string[] {
    return [];
  }

  public async checkHealth(): Promise<{ healthy: boolean; latencyMs: number }> {
    const start = Date.now();
    try {
      fs.accessSync(this.baseDir, fs.constants.R_OK | fs.constants.W_OK);
      return { healthy: true, latencyMs: Date.now() - start };
    } catch {
      return { healthy: false, latencyMs: Date.now() - start };
    }
  }

  /**
   * Resolves safe path isolated by userId to prevent cross-user leakage
   */
  private getUserSandboxDir(userId: string): string {
    const safeUserId = (userId || 'user_default_local').replace(/[^a-zA-Z0-9_-]/g, '_');
    const userDir = path.resolve(this.baseDir, safeUserId);
    if (!fs.existsSync(userDir)) {
      fs.mkdirSync(userDir, { recursive: true });
    }
    return userDir;
  }

  private resolveSafeFilePath(userDir: string, filename: string): string {
    if (filename.includes('..') || path.isAbsolute(filename)) {
      throw new Error('PATH_TRAVERSAL: Security violation: Attempted path traversal outside user sandbox');
    }
    const fullPath = path.resolve(userDir, filename);
    // Strict path traversal containment check
    if (!fullPath.startsWith(userDir)) {
      throw new Error('PATH_TRAVERSAL: Security violation: Attempted path traversal outside user sandbox');
    }
    return fullPath;
  }

  public async execute(
    operation: string,
    args: FileOperationArgs,
    context: IntegrationContext
  ): Promise<IntegrationResult<any>> {
    const startTime = Date.now();
    const action = args?.action || operation;
    const userDir = this.getUserSandboxDir(context.userId);

    try {
      if (action === 'list') {
        const files = fs.readdirSync(userDir);
        return {
          success: true,
          data: {
            action: 'list',
            files,
            count: files.length,
            messageBn: `মোট ${files.length}টি ফাইল পাওয়া গেছে।`,
          },
          provenance: ResultVerifier.createProvenance('TOOL_RESULT', 'User Files Sandbox', this.providerId),
          latencyMs: Date.now() - startTime,
          retryCount: 0,
        };
      }

      if (action === 'search') {
        const query = (args.query || '').toLowerCase();
        const files = fs.readdirSync(userDir);
        const matches: string[] = [];

        for (const file of files) {
          if (file.toLowerCase().includes(query)) {
            matches.push(file);
          } else {
            // Read content snippet
            const fullPath = path.join(userDir, file);
            try {
              const content = fs.readFileSync(fullPath, 'utf-8');
              if (content.toLowerCase().includes(query)) {
                matches.push(file);
              }
            } catch {
              // ignore binary or unreadable files
            }
          }
        }

        return {
          success: true,
          data: {
            action: 'search',
            query,
            matches,
            count: matches.length,
          },
          provenance: ResultVerifier.createProvenance('TOOL_RESULT', 'User Files Sandbox', this.providerId),
          latencyMs: Date.now() - startTime,
          retryCount: 0,
        };
      }

      if (!args.filename) {
        throw new Error('Filename is required for read, write, and delete operations');
      }

      const safePath = this.resolveSafeFilePath(userDir, args.filename);
      const filename = path.basename(safePath);

      if (action === 'read') {
        if (!fs.existsSync(safePath)) {
          throw new Error(`ফাইল '${filename}' পাওয়া যায়নি।`);
        }
        const content = fs.readFileSync(safePath, 'utf-8');
        return {
          success: true,
          data: {
            action: 'read',
            filename,
            content,
            sizeBytes: Buffer.byteLength(content, 'utf-8'),
          },
          provenance: ResultVerifier.createProvenance('TOOL_RESULT', 'User Files Sandbox', this.providerId),
          latencyMs: Date.now() - startTime,
          retryCount: 0,
        };
      }

      // Write & Delete require explicit user confirmation
      if (action === 'write') {
        if (!context.userConfirmed) {
          return {
            success: false,
            error: `ফাইল '${filename}' সংরক্ষণের জন্য ব্যবহারকারীর স্পষ্ট অনুমোদন আবশ্যক।`,
            errorClass: 'PERMISSION_DENIED',
            provenance: ResultVerifier.createProvenance('TOOL_RESULT', 'User Files Sandbox', this.providerId, undefined, { isVerified: false }),
            latencyMs: Date.now() - startTime,
            retryCount: 0,
          };
        }

        fs.writeFileSync(safePath, args.content || '', 'utf-8');
        return {
          success: true,
          data: {
            action: 'write',
            filename,
            sizeBytes: Buffer.byteLength(args.content || '', 'utf-8'),
            messageBn: `ফাইল '${filename}' সফলভাবে সংরক্ষিত হয়েছে।`,
          },
          provenance: ResultVerifier.createProvenance('TOOL_RESULT', 'User Files Sandbox', this.providerId),
          latencyMs: Date.now() - startTime,
          retryCount: 0,
        };
      }

      if (action === 'delete') {
        if (!context.userConfirmed) {
          return {
            success: false,
            error: `ফাইল '${filename}' মুছে ফেলার জন্য ব্যবহারকারীর স্পষ্ট অনুমোদন আবশ্যক।`,
            errorClass: 'PERMISSION_DENIED',
            provenance: ResultVerifier.createProvenance('TOOL_RESULT', 'User Files Sandbox', this.providerId, undefined, { isVerified: false }),
            latencyMs: Date.now() - startTime,
            retryCount: 0,
          };
        }

        if (!fs.existsSync(safePath)) {
          throw new Error(`ফাইল '${filename}' মুছে ফেলার জন্য পাওয়া যায়নি।`);
        }

        fs.unlinkSync(safePath);
        return {
          success: true,
          data: {
            action: 'delete',
            filename,
            messageBn: `ফাইল '${filename}' সফলভাবে মুছে ফেলা হয়েছে।`,
          },
          provenance: ResultVerifier.createProvenance('TOOL_RESULT', 'User Files Sandbox', this.providerId),
          latencyMs: Date.now() - startTime,
          retryCount: 0,
        };
      }

      throw new Error(`Unsupported file action: ${action}`);
    } catch (err: any) {
      return {
        success: false,
        error: err.message,
        errorClass: err.message.includes('Security violation') ? 'PERMISSION_DENIED' : 'VALIDATION_ERROR',
        provenance: ResultVerifier.createProvenance('TOOL_RESULT', 'User Files Sandbox', this.providerId, undefined, { isVerified: false }),
        latencyMs: Date.now() - startTime,
        retryCount: 0,
      };
    }
  }
}
