/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { IntegrationAdapter } from './adapterInterface';
import {
  IntegrationCategory,
  IntegrationAuthMethod,
  IntegrationContext,
  IntegrationResult,
} from '../../../shared/types/integration';
import { ResultVerifier } from '../verification/resultVerifier';

export interface CalculatorArgs {
  operation?: 'calculate' | 'convert_units' | 'date_time';
  expression?: string;
  fromUnit?: string;
  toUnit?: string;
  value?: number;
  format?: string;
}

export class CalculatorAdapter implements IntegrationAdapter<CalculatorArgs, any> {
  public readonly integrationId = 'integration:calculator';
  public readonly category: IntegrationCategory = 'CALCULATOR';
  public readonly providerId = 'ast_evaluator';
  public readonly displayNameBn = 'গাণিতিক হিসাব ও রূপান্তর';
  public readonly displayNameEn = 'Scientific Math & Utility Engine';
  public readonly authMethod: IntegrationAuthMethod = 'LOCAL_SYSTEM';
  public readonly defaultTimeoutMs = 1500;
  public readonly supportedOperations = ['calculate', 'convert_units', 'date_time'];
  public readonly requiredPermissions = ['READ_ONLY'];

  public isConfigured(): boolean {
    return true; // Local engine is always configured and available offline
  }

  public getMissingCredentials(): string[] {
    return [];
  }

  public async checkHealth(): Promise<{ healthy: boolean; latencyMs: number }> {
    return { healthy: true, latencyMs: 1 };
  }

  /**
   * Safe math evaluation using recursive token evaluation (NO eval(), NO Function())
   */
  public safeEvaluate(expr: string): number {
    // Sanitize: allow numbers, spaces, operators, parens, decimal points
    const cleaned = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
    if (!/^[0-9+\-*/().^\s%]+$/.test(cleaned)) {
      throw new Error('Invalid characters in arithmetic expression');
    }

    // Tokenize
    const tokens = cleaned.match(/([0-9.]+|[+\-*/%^()])/g) || [];
    let pos = 0;

    const parsePrimary = (): number => {
      const token = tokens[pos++];
      if (!token) throw new Error('Unexpected end of expression');
      if (token === '(') {
        const val = parseAddSub();
        if (tokens[pos++] !== ')') throw new Error('Mismatched parentheses');
        return val;
      }
      if (token === '-') return -parsePrimary();
      if (token === '+') return parsePrimary();
      const num = parseFloat(token);
      if (isNaN(num)) throw new Error(`Invalid numeric token: ${token}`);
      return num;
    };

    const parsePow = (): number => {
      let left = parsePrimary();
      while (pos < tokens.length && tokens[pos] === '^') {
        pos++;
        const right = parsePrimary();
        left = Math.pow(left, right);
      }
      return left;
    };

    const parseMulDiv = (): number => {
      let left = parsePow();
      while (pos < tokens.length && (tokens[pos] === '*' || tokens[pos] === '/' || tokens[pos] === '%')) {
        const op = tokens[pos++];
        const right = parsePow();
        if (op === '*') left = left * right;
        else if (op === '/') {
          if (right === 0) throw new Error('Division by zero is undefined');
          left = left / right;
        } else if (op === '%') {
          left = left % right;
        }
      }
      return left;
    };

    const parseAddSub = (): number => {
      let left = parseMulDiv();
      while (pos < tokens.length && (tokens[pos] === '+' || tokens[pos] === '-')) {
        const op = tokens[pos++];
        const right = parseMulDiv();
        if (op === '+') left = left + right;
        else if (op === '-') left = left - right;
      }
      return left;
    };

    const result = parseAddSub();
    if (pos < tokens.length) throw new Error('Unexpected extra tokens in expression');
    return result;
  }

  /**
   * Unit conversion logic
   */
  public convertUnits(value: number, fromUnit: string, toUnit: string): { from: string; to: string; original: number; converted: number } {
    const from = fromUnit.toLowerCase().trim();
    const to = toUnit.toLowerCase().trim();

    // Temperature
    if (from === 'c' && to === 'f') return { from, to, original: value, converted: (value * 9) / 5 + 32 };
    if (from === 'f' && to === 'c') return { from, to, original: value, converted: ((value - 32) * 5) / 9 };
    if (from === 'c' && to === 'k') return { from, to, original: value, converted: value + 273.15 };
    if (from === 'k' && to === 'c') return { from, to, original: value, converted: value - 273.15 };

    // Length conversion to meters
    const lengthToMeters: Record<string, number> = {
      m: 1,
      meter: 1,
      meters: 1,
      km: 1000,
      kilometer: 1000,
      cm: 0.01,
      centimeter: 0.01,
      mm: 0.001,
      millimeter: 0.001,
      mile: 1609.344,
      miles: 1609.344,
      yard: 0.9144,
      foot: 0.3048,
      feet: 0.3048,
      ft: 0.3048,
      inch: 0.0254,
      inches: 0.0254,
    };

    if (lengthToMeters[from] && lengthToMeters[to]) {
      const inMeters = value * lengthToMeters[from];
      const converted = inMeters / lengthToMeters[to];
      return { from, to, original: value, converted };
    }

    // Weight conversion to grams
    const weightToGrams: Record<string, number> = {
      g: 1,
      gram: 1,
      grams: 1,
      kg: 1000,
      kilogram: 1000,
      mg: 0.001,
      milligram: 0.001,
      lb: 453.592,
      pound: 453.592,
      pounds: 453.592,
      oz: 28.3495,
      ounce: 28.3495,
    };

    if (weightToGrams[from] && weightToGrams[to]) {
      const inGrams = value * weightToGrams[from];
      const converted = inGrams / weightToGrams[to];
      return { from, to, original: value, converted };
    }

    throw new Error(`Unsupported conversion from '${fromUnit}' to '${toUnit}'`);
  }

  public async execute(
    operation: string,
    args: CalculatorArgs,
    context: IntegrationContext
  ): Promise<IntegrationResult<any>> {
    const startTime = Date.now();
    const op = args?.operation || operation || 'calculate';

    try {
      if (op === 'calculate') {
        if (!args.expression) throw new Error('Mathematical expression is required');
        const val = this.safeEvaluate(args.expression);
        return {
          success: true,
          data: {
            expression: args.expression,
            result: val,
            resultBn: val.toLocaleString('bn-BD'),
          },
          provenance: ResultVerifier.createProvenance('TOOL_RESULT', 'Local AST Math Evaluator', this.providerId),
          latencyMs: Date.now() - startTime,
          retryCount: 0,
        };
      }

      if (op === 'convert_units') {
        if (args.value === undefined || !args.fromUnit || !args.toUnit) {
          throw new Error('value, fromUnit, and toUnit are required for unit conversion');
        }
        const converted = this.convertUnits(args.value, args.fromUnit, args.toUnit);
        return {
          success: true,
          data: converted,
          provenance: ResultVerifier.createProvenance('TOOL_RESULT', 'Local Unit Converter', this.providerId),
          latencyMs: Date.now() - startTime,
          retryCount: 0,
        };
      }

      if (op === 'date_time') {
        const now = new Date();
        const bstTime = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Dhaka' }));
        return {
          success: true,
          data: {
            iso: now.toISOString(),
            bangladeshTime: bstTime.toLocaleTimeString('bn-BD', { hour12: true }),
            bangladeshDate: bstTime.toLocaleDateString('bn-BD', { dateStyle: 'full' }),
            timeZone: 'Asia/Dhaka (BST, UTC+6)',
          },
          provenance: ResultVerifier.createProvenance('TOOL_RESULT', 'Local System Clock (BST)', this.providerId),
          latencyMs: Date.now() - startTime,
          retryCount: 0,
        };
      }

      throw new Error(`Unsupported calculator operation: ${op}`);
    } catch (err: any) {
      return {
        success: false,
        error: err.message,
        errorClass: 'VALIDATION_ERROR',
        provenance: ResultVerifier.createProvenance('TOOL_RESULT', 'Calculator', this.providerId, undefined, { isVerified: false }),
        latencyMs: Date.now() - startTime,
        retryCount: 0,
      };
    }
  }
}
