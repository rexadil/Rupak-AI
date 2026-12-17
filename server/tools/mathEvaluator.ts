/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Safe Mathematical Expression Parser and Evaluator.
 * Uses Shunting-Yard algorithm and Reverse Polish Notation (RPN).
 * Zero `eval()` or Function() execution. 100% safe.
 */

type TokenType = 'NUMBER' | 'OP' | 'LPAREN' | 'RPAREN' | 'FUNC' | 'COMMA';

interface Token {
  type: TokenType;
  value: string;
}

const OPERATORS: Record<string, { prec: number; assoc: 'L' | 'R'; exec: (...args: number[]) => number }> = {
  '+': { prec: 2, assoc: 'L', exec: (a, b) => a + b },
  '-': { prec: 2, assoc: 'L', exec: (a, b) => a - b },
  '*': { prec: 3, assoc: 'L', exec: (a, b) => a * b },
  '/': {
    prec: 3,
    assoc: 'L',
    exec: (a, b) => {
      if (b === 0) throw new Error('Division by zero is undefined');
      return a / b;
    },
  },
  '%': {
    prec: 3,
    assoc: 'L',
    exec: (a, b) => {
      if (b === 0) throw new Error('Modulo by zero is undefined');
      return a % b;
    },
  },
  '^': { prec: 4, assoc: 'R', exec: (a, b) => Math.pow(a, b) },
  'u-': { prec: 5, assoc: 'R', exec: (a) => -a }, // Unary negation
};

const FUNCTIONS: Record<string, (...args: number[]) => number> = {
  sqrt: (x) => {
    if (x < 0) throw new Error('Square root of negative number');
    return Math.sqrt(x);
  },
  abs: Math.abs,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
  sin: (x) => Math.sin((x * Math.PI) / 180), // Accepts degrees
  cos: (x) => Math.cos((x * Math.PI) / 180),
  tan: (x) => Math.tan((x * Math.PI) / 180),
  log: (x) => {
    if (x <= 0) throw new Error('Logarithm of non-positive number');
    return Math.log10(x);
  },
  ln: (x) => {
    if (x <= 0) throw new Error('Natural log of non-positive number');
    return Math.log(x);
  },
};

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  π: Math.PI,
  e: Math.E,
};

export function evaluateMathExpression(expr: string): number {
  const sanitized = expr.toLowerCase().replace(/\s+/g, '');
  if (!sanitized) throw new Error('Empty expression');

  // Tokenize
  const tokens: Token[] = [];
  let i = 0;
  let expectUnary = true;

  while (i < sanitized.length) {
    const ch = sanitized[i];

    // Numbers & decimals
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < sanitized.length && /[0-9.]/.test(sanitized[i])) {
        numStr += sanitized[i];
        i++;
      }
      tokens.push({ type: 'NUMBER', value: numStr });
      expectUnary = false;
      continue;
    }

    // Letters (functions or constants)
    if (/[a-zπ]/.test(ch)) {
      let word = '';
      while (i < sanitized.length && /[a-z0-9_π]/.test(sanitized[i])) {
        word += sanitized[i];
        i++;
      }
      if (CONSTANTS[word] !== undefined) {
        tokens.push({ type: 'NUMBER', value: String(CONSTANTS[word]) });
        expectUnary = false;
      } else if (FUNCTIONS[word] !== undefined) {
        tokens.push({ type: 'FUNC', value: word });
        expectUnary = true;
      } else {
        throw new Error(`Unknown identifier: ${word}`);
      }
      continue;
    }

    // Operators
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '%' || ch === '^') {
      if (ch === '-' && expectUnary) {
        tokens.push({ type: 'OP', value: 'u-' });
      } else {
        tokens.push({ type: 'OP', value: ch });
      }
      expectUnary = true;
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'LPAREN', value: '(' });
      expectUnary = true;
      i++;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'RPAREN', value: ')' });
      expectUnary = false;
      i++;
      continue;
    }

    if (ch === ',') {
      tokens.push({ type: 'COMMA', value: ',' });
      expectUnary = true;
      i++;
      continue;
    }

    throw new Error(`Unexpected character: ${ch}`);
  }

  // Shunting-Yard algorithm: Tokens -> RPN (Reverse Polish Notation)
  const outputQueue: Token[] = [];
  const opStack: Token[] = [];

  for (const token of tokens) {
    if (token.type === 'NUMBER') {
      outputQueue.push(token);
    } else if (token.type === 'FUNC') {
      opStack.push(token);
    } else if (token.type === 'OP') {
      const o1 = token.value;
      const p1 = OPERATORS[o1];
      while (opStack.length > 0) {
        const top = opStack[opStack.length - 1];
        if (top.type === 'FUNC') {
          outputQueue.push(opStack.pop()!);
          continue;
        }
        if (top.type === 'OP') {
          const o2 = top.value;
          const p2 = OPERATORS[o2];
          if (
            (p1.assoc === 'L' && p1.prec <= p2.prec) ||
            (p1.assoc === 'R' && p1.prec < p2.prec)
          ) {
            outputQueue.push(opStack.pop()!);
            continue;
          }
        }
        break;
      }
      opStack.push(token);
    } else if (token.type === 'LPAREN') {
      opStack.push(token);
    } else if (token.type === 'RPAREN') {
      let foundLparen = false;
      while (opStack.length > 0) {
        const top = opStack.pop()!;
        if (top.type === 'LPAREN') {
          foundLparen = true;
          break;
        }
        outputQueue.push(top);
      }
      if (!foundLparen) throw new Error('Mismatched parentheses');
      if (opStack.length > 0 && opStack[opStack.length - 1].type === 'FUNC') {
        outputQueue.push(opStack.pop()!);
      }
    }
  }

  while (opStack.length > 0) {
    const top = opStack.pop()!;
    if (top.type === 'LPAREN' || top.type === 'RPAREN') {
      throw new Error('Mismatched parentheses');
    }
    outputQueue.push(top);
  }

  // Evaluate RPN
  const evalStack: number[] = [];
  for (const token of outputQueue) {
    if (token.type === 'NUMBER') {
      evalStack.push(parseFloat(token.value));
    } else if (token.type === 'OP') {
      const op = OPERATORS[token.value];
      if (token.value === 'u-') {
        if (evalStack.length < 1) throw new Error('Invalid unary negation');
        const a = evalStack.pop()!;
        evalStack.push(op.exec(a));
      } else {
        if (evalStack.length < 2) throw new Error('Invalid binary operator operand');
        const b = evalStack.pop()!;
        const a = evalStack.pop()!;
        evalStack.push(op.exec(a, b));
      }
    } else if (token.type === 'FUNC') {
      const fn = FUNCTIONS[token.value];
      if (evalStack.length < 1) throw new Error(`Missing argument for function ${token.value}`);
      const a = evalStack.pop()!;
      evalStack.push(fn(a));
    }
  }

  if (evalStack.length !== 1) {
    throw new Error('Invalid mathematical expression');
  }

  const res = evalStack[0];
  if (!isFinite(res) || isNaN(res)) {
    throw new Error('Calculation produced non-finite or NaN result');
  }

  return Math.round(res * 100000000) / 100000000;
}
