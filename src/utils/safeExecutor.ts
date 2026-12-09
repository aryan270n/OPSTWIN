import type {
  ExecutionResult,
  Language,
  TestCase,
  TestCaseResult,
} from '../types/opstwin';

function normalizeOutput(val: unknown): string {
  if (val === undefined) return 'undefined';
  if (val === null) return 'null';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

function outputsMatch(actual: string, expected: string): boolean {
  const normA = actual.replace(/\s+/g, '').toLowerCase();
  const normE = expected.trim().replace(/\s+/g, '').toLowerCase();
  if (normA === normE) return true;
  const numA = Number(actual);
  const numE = Number(expected);
  if (!Number.isNaN(numA) && !Number.isNaN(numE) && Math.abs(numA - numE) < 1e-6) {
    return true;
  }
  return actual.trim() === expected.trim();
}

/**
 * Isolated Web Worker execution for JavaScript (zero server execution, 2.5s timeout guard).
 */
async function executeJavaScriptInWorker(
  code: string,
  stdin: string,
  testCases: TestCase[]
): Promise<ExecutionResult> {
  const start = performance.now();

  const workerSource = `
    const fetch = undefined;
    const XMLHttpRequest = undefined;
    const WebSocket = undefined;
    const EventSource = undefined;
    const importScripts = undefined;

    self.onmessage = async (event) => {
      const { code, stdin, testCases } = event.data;
      const logs = [];
      const errs = [];
      const stdinLines = String(stdin || '').split('\\n');
      let stdinIdx = 0;

      const console = {
        log: (...args) => logs.push(args.map((a) => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ')),
        info: (...args) => logs.push(args.map((a) => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ')),
        warn: (...args) => logs.push('[warn] ' + args.map(String).join(' ')),
        error: (...args) => errs.push(args.map(String).join(' ')),
      };
      const readline = () => stdinLines[stdinIdx++] ?? '';
      const prompt = readline;

      let runtimeError = null;
      const testResults = [];

      try {
        const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;
        const wrappedBody = code + '\\n' +
          'const __testOut = [];\\n' +
          'for (const tc of __testCases) {\\n' +
          '  const t0 = performance.now();\\n' +
          '  try {\\n' +
          '    const val = await eval("(" + tc.input + ")");\\n' +
          '    __testOut.push({ id: tc.id, name: tc.name, ok: true, value: val, durationMs: Math.round(performance.now() - t0) });\\n' +
          '  } catch (e) {\\n' +
          '    __testOut.push({ id: tc.id, name: tc.name, ok: false, error: e && e.message ? e.message : String(e), durationMs: Math.round(performance.now() - t0) });\\n' +
          '  }\\n' +
          '}\\n' +
          'return __testOut;';

        const fn = new AsyncFunction('console', 'readline', 'prompt', '__testCases', wrappedBody);
        const rawResults = await fn(console, readline, prompt, testCases);
        for (const r of rawResults) {
          testResults.push(r);
        }
      } catch (err) {
        runtimeError = err && err.stack ? err.message : String(err);
      }

      self.postMessage({
        logs,
        errs,
        runtimeError,
        testResults,
      });
    };
  `;

  return new Promise<ExecutionResult>((resolve) => {
    const blob = new Blob([workerSource], { type: 'application/javascript' });
    const blobUrl = URL.createObjectURL(blob);
    const worker = new Worker(blobUrl);

    const timer = window.setTimeout(() => {
      worker.terminate();
      URL.revokeObjectURL(blobUrl);
      resolve({
        success: false,
        allPassed: false,
        stdout: '',
        stderr: 'Execution timed out after 2500ms (possible infinite loop).',
        durationMs: 2500,
        engine: 'web-worker',
        testResults: testCases.map((tc) => ({
          id: tc.id,
          name: tc.name,
          passed: false,
          expected: tc.expectedOutput,
          actual: '',
          error: 'Timeout (2500ms)',
          durationMs: 2500,
        })),
      });
    }, 2500);

    worker.onmessage = (e) => {
      window.clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(blobUrl);

      const { logs, errs, runtimeError, testResults: rawTests } = e.data as {
        logs: string[];
        errs: string[];
        runtimeError: string | null;
        testResults: Array<{
          id: string;
          name: string;
          ok: boolean;
          value?: unknown;
          error?: string;
          durationMs: number;
        }>;
      };

      const formattedTests: TestCaseResult[] = testCases.map((tc) => {
        const match = rawTests.find((r) => r.id === tc.id);
        if (!match) {
          return {
            id: tc.id,
            name: tc.name,
            passed: false,
            expected: tc.expectedOutput,
            actual: '',
            error: runtimeError ?? 'Test did not execute due to earlier runtime error.',
            durationMs: 0,
          };
        }
        if (!match.ok) {
          return {
            id: tc.id,
            name: tc.name,
            passed: false,
            expected: tc.expectedOutput,
            actual: '',
            error: match.error ?? 'Error',
            durationMs: match.durationMs,
          };
        }
        const actualStr = normalizeOutput(match.value);
        return {
          id: tc.id,
          name: tc.name,
          passed: outputsMatch(actualStr, tc.expectedOutput),
          expected: tc.expectedOutput,
          actual: actualStr,
          durationMs: match.durationMs,
        };
      });

      const stderrParts = [...errs];
      if (runtimeError) stderrParts.push(runtimeError);
      const stderr = stderrParts.join('\n').trim();
      const success = !runtimeError && errs.length === 0;
      const allPassed =
        success &&
        (formattedTests.length === 0 || formattedTests.every((t) => t.passed));

      resolve({
        success,
        allPassed,
        stdout: logs.join('\n'),
        stderr,
        durationMs: Math.max(1, Math.round(performance.now() - start)),
        engine: 'web-worker',
        testResults: formattedTests,
      });
    };

    worker.onerror = (err) => {
      window.clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(blobUrl);
      resolve({
        success: false,
        allPassed: false,
        stdout: '',
        stderr: err.message || 'JavaScript syntax or worker error.',
        durationMs: Math.max(1, Math.round(performance.now() - start)),
        engine: 'web-worker',
        testResults: testCases.map((tc) => ({
          id: tc.id,
          name: tc.name,
          passed: false,
          expected: tc.expectedOutput,
          actual: '',
          error: err.message || 'Syntax error',
          durationMs: 0,
        })),
      });
    };

    worker.postMessage({ code, stdin, testCases });
  });
}

// ============================================================================
// Pure-TypeScript Safe Sandboxed Interpreter for Python, C++, and Java
// ============================================================================

interface SandboxFn {
  __fn: true;
  name: string;
  params: string[];
  body: Stmt[];
  closure: Env;
}

type SandboxVal =
  | number
  | string
  | boolean
  | null
  | SandboxVal[]
  | Record<string, unknown>
  | SandboxFn;

function isSandboxFn(val: SandboxVal): val is SandboxFn {
  return (
    Boolean(val) &&
    typeof val === 'object' &&
    !Array.isArray(val) &&
    (val as { __fn?: unknown }).__fn === true
  );
}

class ReturnSignal {
  value: SandboxVal;
  constructor(value: SandboxVal) {
    this.value = value;
  }
}
class BreakSignal {}
class ContinueSignal {}

interface Env {
  vars: Map<string, SandboxVal>;
  parent?: Env;
}

function getVar(env: Env, name: string): { found: boolean; value: SandboxVal } {
  let cur: Env | undefined = env;
  while (cur) {
    if (cur.vars.has(name)) {
      return { found: true, value: cur.vars.get(name) ?? null };
    }
    cur = cur.parent;
  }
  return { found: false, value: null };
}

function setVar(env: Env, name: string, val: SandboxVal, declareLocal = false): void {
  if (!declareLocal) {
    let cur: Env | undefined = env;
    while (cur) {
      if (cur.vars.has(name)) {
        cur.vars.set(name, val);
        return;
      }
      cur = cur.parent;
    }
  }
  env.vars.set(name, val);
}

type Stmt =
  | { kind: 'expr'; line: number; expr: string }
  | { kind: 'assign'; line: number; target: string; op: string; expr: string; isDecl?: boolean }
  | { kind: 'return'; line: number; expr: string }
  | { kind: 'if'; line: number; branches: Array<{ cond: string | null; body: Stmt[] }> }
  | { kind: 'for_in'; line: number; varName: string; iterExpr: string; body: Stmt[] }
  | { kind: 'for_c'; line: number; init: string; cond: string; step: string; body: Stmt[] }
  | { kind: 'while'; line: number; cond: string; body: Stmt[] }
  | { kind: 'func'; line: number; name: string; params: string[]; body: Stmt[] }
  | { kind: 'break'; line: number }
  | { kind: 'continue'; line: number };

interface Token {
  type: 'num' | 'str' | 'id' | 'op' | 'punc';
  val: string;
}

function tokenizeExpr(input: string, lang: 'python' | 'cpp' | 'java'): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let str = '';
      i++;
      while (i < input.length && input[i] !== quote) {
        if (input[i] === '\\' && i + 1 < input.length) {
          i++;
          const esc = input[i];
          str += esc === 'n' ? '\n' : esc === 't' ? '\t' : esc;
        } else {
          str += input[i];
        }
        i++;
      }
      i++;
      tokens.push({ type: 'str', val: str });
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(input[i + 1] ?? ''))) {
      let num = '';
      while (i < input.length && /[0-9.]/.test(input[i])) {
        num += input[i++];
      }
      tokens.push({ type: 'num', val: num });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let id = '';
      while (i < input.length && /[a-zA-Z0-9_]/.test(input[i])) {
        id += input[i++];
      }
      if (lang === 'python' && (id === 'and' || id === 'or' || id === 'not' || id === 'in')) {
        tokens.push({ type: 'op', val: id });
      } else {
        tokens.push({ type: 'id', val: id });
      }
      continue;
    }
    const two = input.slice(i, i + 2);
    if (['==', '!=', '<=', '>=', '//', '**', '&&', '||', '<<', '>>', '+=', '-=', '*=', '/='].includes(two)) {
      tokens.push({ type: 'op', val: two });
      i += 2;
      continue;
    }
    if ('+-*/%<>!='.includes(ch)) {
      tokens.push({ type: 'op', val: ch });
      i++;
      continue;
    }
    if ('()[]{},.:;'.includes(ch)) {
      tokens.push({ type: 'punc', val: ch });
      i++;
      continue;
    }
    i++;
  }
  return tokens;
}

class SandboxRuntime {
  lang: 'python' | 'cpp' | 'java';
  stdout: string[] = [];
  steps = 0;
  depth = 0;
  stdinLines: string[];
  stdinIdx = 0;

  constructor(lang: 'python' | 'cpp' | 'java', stdin: string) {
    this.lang = lang;
    this.stdinLines = stdin.split('\n');
  }

  tick(line: number) {
    this.steps++;
    if (this.steps > 25_000) {
      throw new Error(`Execution Timeout at line ${line}: exceeded 25,000 sandbox steps.`);
    }
  }

  isTruthy(v: SandboxVal): boolean {
    if (v === null || v === false || v === 0 || v === '') return false;
    if (Array.isArray(v)) return v.length > 0;
    if (typeof v === 'object' && !('__fn' in v)) return Object.keys(v).length > 0;
    return true;
  }

  formatVal(v: SandboxVal): string {
    if (v === null) return this.lang === 'python' ? 'None' : 'null';
    if (typeof v === 'boolean') return this.lang === 'python' ? (v ? 'True' : 'False') : String(v);
    if (typeof v === 'number' || typeof v === 'string') return String(v);
    if (Array.isArray(v)) return `[${v.map((item) => this.formatVal(item)).join(', ')}]`;
    return JSON.stringify(v);
  }

  evalExpr(exprStr: string, env: Env, line: number): SandboxVal {
    const trimmed = exprStr.trim();
    if (!trimmed) return null;

    // Handle C++/Java cout << a << b
    if (this.lang === 'cpp' && /^std::cout\s*<<|^cout\s*<</.test(trimmed)) {
      const parts = trimmed.replace(/^(std::)?cout\s*<</, '').split('<<');
      let out = '';
      let hasNewline = false;
      for (const part of parts) {
        const p = part.trim();
        if (p === 'endl' || p === 'std::endl') {
          hasNewline = true;
        } else if (p) {
          out += this.formatVal(this.evalExpr(p, env, line));
        }
      }
      this.stdout.push(hasNewline ? out : out);
      return null;
    }

    const tokens = tokenizeExpr(trimmed, this.lang);
    let pos = 0;

    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const parseOr = (): SandboxVal => {
      let left = parseAnd();
      while (peek()?.type === 'op' && (peek()!.val === 'or' || peek()!.val === '||')) {
        consume();
        const right = parseAnd();
        left = this.isTruthy(left) ? left : right;
      }
      return left;
    };

    const parseAnd = (): SandboxVal => {
      let left = parseNot();
      while (peek()?.type === 'op' && (peek()!.val === 'and' || peek()!.val === '&&')) {
        consume();
        const right = parseNot();
        left = this.isTruthy(left) ? right : left;
      }
      return left;
    };

    const parseNot = (): SandboxVal => {
      if (peek()?.type === 'op' && (peek()!.val === 'not' || peek()!.val === '!')) {
        consume();
        return !this.isTruthy(parseNot());
      }
      return parseCompare();
    };

    const parseCompare = (): SandboxVal => {
      let left = parseAdd();
      while (
        peek()?.type === 'op' &&
        ['==', '!=', '<', '<=', '>', '>=', 'in'].includes(peek()!.val)
      ) {
        const op = consume().val;
        const right = parseAdd();
        switch (op) {
          case '==':
            left = left === right;
            break;
          case '!=':
            left = left !== right;
            break;
          case '<':
            left = Number(left) < Number(right);
            break;
          case '<=':
            left = Number(left) <= Number(right);
            break;
          case '>':
            left = Number(left) > Number(right);
            break;
          case '>=':
            left = Number(left) >= Number(right);
            break;
          case 'in':
            if (Array.isArray(right)) left = right.includes(left);
            else if (typeof right === 'string') left = right.includes(String(left));
            else left = false;
            break;
        }
      }
      return left;
    };

    const parseAdd = (): SandboxVal => {
      let left = parseMul();
      while (peek()?.type === 'op' && (peek()!.val === '+' || peek()!.val === '-')) {
        const op = consume().val;
        const right = parseMul();
        if (op === '+') {
          if (typeof left === 'string' || typeof right === 'string') {
            left = String(left) + String(right);
          } else if (Array.isArray(left) && Array.isArray(right)) {
            left = [...left, ...right];
          } else {
            left = Number(left) + Number(right);
          }
        } else {
          left = Number(left) - Number(right);
        }
      }
      return left;
    };

    const parseMul = (): SandboxVal => {
      let left = parseUnary();
      while (
        peek()?.type === 'op' &&
        ['*', '/', '//', '%', '**'].includes(peek()!.val)
      ) {
        const op = consume().val;
        const right = parseUnary();
        const a = Number(left);
        const b = Number(right);
        if ((op === '/' || op === '//' || op === '%') && b === 0) {
          throw new Error(`ZeroDivisionError at line ${line}: division by zero`);
        }
        if (op === '*') left = a * b;
        else if (op === '/') left = this.lang === 'python' ? a / b : Number.isInteger(a) && Number.isInteger(b) ? Math.trunc(a / b) : a / b;
        else if (op === '//') left = Math.floor(a / b);
        else if (op === '%') left = a % b;
        else if (op === '**') left = Math.pow(a, b);
      }
      return left;
    };

    const parseUnary = (): SandboxVal => {
      if (peek()?.type === 'op' && (peek()!.val === '-' || peek()!.val === '+')) {
        const op = consume().val;
        const val = Number(parseUnary());
        return op === '-' ? -val : val;
      }
      return parsePostfix();
    };

    const parsePostfix = (): SandboxVal => {
      let val = parsePrimary();
      while (peek()) {
        if (peek()?.type === 'punc' && peek()!.val === '(') {
          consume(); // '('
          const args: SandboxVal[] = [];
          while (peek() && !(peek()!.type === 'punc' && peek()!.val === ')')) {
            args.push(parseOr());
            if (peek()?.type === 'punc' && peek()!.val === ',') consume();
          }
          if (peek()?.type === 'punc' && peek()!.val === ')') consume();
          val = this.invokeCallable(val, args, line);
        } else if (peek()?.type === 'punc' && peek()!.val === '[') {
          consume(); // '['
          const idxRaw = parseOr();
          if (peek()?.type === 'punc' && peek()!.val === ']') consume();
          const idx = Number(idxRaw);
          if (Array.isArray(val)) {
            const actualIdx = idx < 0 && this.lang === 'python' ? val.length + idx : idx;
            if (!Number.isInteger(actualIdx) || actualIdx < 0 || actualIdx >= val.length) {
              throw new Error(
                this.lang === 'python'
                  ? `IndexError at line ${line}: list index out of range (index ${idx}, length ${val.length})`
                  : `Runtime Error at line ${line}: Array index out of bounds (index ${idx}, valid range 0..${Math.max(0, val.length - 1)})`
              );
            }
            val = val[actualIdx];
          } else if (typeof val === 'string') {
            if (idx < 0 || idx >= val.length) {
              throw new Error(`IndexError at line ${line}: string index out of range`);
            }
            val = val[idx];
          } else if (val && typeof val === 'object') {
            val = (val as Record<string, SandboxVal>)[String(idxRaw)] ?? null;
          }
        } else if (peek()?.type === 'punc' && peek()!.val === '.') {
          consume(); // '.'
          const prop = consume()?.val ?? '';
          if (peek()?.type === 'punc' && peek()!.val === '(') {
            consume();
            const args: SandboxVal[] = [];
            while (peek() && !(peek()!.type === 'punc' && peek()!.val === ')')) {
              args.push(parseOr());
              if (peek()?.type === 'punc' && peek()!.val === ',') consume();
            }
            if (peek()?.type === 'punc' && peek()!.val === ')') consume();
            val = this.invokeMethod(val, prop, args, line);
          } else {
            if ((prop === 'length' || prop === 'size') && Array.isArray(val)) {
              val = val.length;
            } else if (prop === 'length' && typeof val === 'string') {
              val = val.length;
            } else if (val && typeof val === 'object') {
              val = (val as Record<string, SandboxVal>)[prop] ?? null;
            }
          }
        } else {
          break;
        }
      }
      return val;
    };

    const parsePrimary = (): SandboxVal => {
      const tok = peek();
      if (!tok) return null;

      if (tok.type === 'num') {
        consume();
        return Number(tok.val);
      }
      if (tok.type === 'str') {
        consume();
        return tok.val;
      }
      if (tok.type === 'punc' && tok.val === '(') {
        consume();
        const v = parseOr();
        if (peek()?.type === 'punc' && peek()!.val === ')') consume();
        return v;
      }
      // List literal [a, b] or C++/Java array initializer {a, b}
      if (tok.type === 'punc' && (tok.val === '[' || tok.val === '{')) {
        const close = tok.val === '[' ? ']' : '}';
        consume();
        const items: SandboxVal[] = [];
        while (peek() && !(peek()!.type === 'punc' && peek()!.val === close)) {
          items.push(parseOr());
          if (peek()?.type === 'punc' && peek()!.val === ',') consume();
        }
        if (peek()?.type === 'punc' && peek()!.val === close) consume();
        return items;
      }
      if (tok.type === 'id') {
        consume();
        const name = tok.val;
        if (name === 'True' || name === 'true') return true;
        if (name === 'False' || name === 'false') return false;
        if (name === 'None' || name === 'null') return null;

        // Check System.out.println
        if (name === 'System' && peek()?.val === '.') {
          // Consume .out.println or .out.print
          let chain = 'System';
          while (peek()?.val === '.') {
            consume();
            chain += '.' + (consume()?.val ?? '');
          }
          if (chain === 'System.out.println' || chain === 'System.out.print') {
            return {
              __fn: true,
              name: '__builtin_print',
              params: [],
              body: [],
              closure: env,
            };
          }
        }

        // Check Math.*
        if (name === 'Math' && peek()?.val === '.') {
          consume();
          const fnName = consume()?.val ?? '';
          return {
            __fn: true,
            name: `__math_${fnName}`,
            params: [],
            body: [],
            closure: env,
          };
        }

        const lookup = getVar(env, name);
        if (lookup.found) return lookup.value;

        // Builtin functions
        if (
          [
            'print',
            'len',
            'sum',
            'min',
            'max',
            'abs',
            'range',
            'int',
            'float',
            'str',
            'bool',
            'list',
            'sorted',
            'round',
            'input',
          ].includes(name)
        ) {
          return {
            __fn: true,
            name: `__builtin_${name}`,
            params: [],
            body: [],
            closure: env,
          };
        }

        throw new Error(`NameError at line ${line}: '${name}' is not defined in sandbox scope.`);
      }

      consume();
      return null;
    };

    return parseOr();
  }

  invokeMethod(target: SandboxVal, method: string, args: SandboxVal[], line: number): SandboxVal {
    if (Array.isArray(target)) {
      if (method === 'append' || method === 'push_back' || method === 'add') {
        target.push(args[0] ?? null);
        return null;
      }
      if (method === 'pop') {
        if (target.length === 0) {
          throw new Error(`IndexError at line ${line}: pop from empty list`);
        }
        return target.pop() ?? null;
      }
      if (method === 'size' || method === 'length') return target.length;
    }
    if (typeof target === 'string') {
      if (method === 'strip' || method === 'trim') return target.trim();
      if (method === 'lower' || method === 'toLowerCase') return target.toLowerCase();
      if (method === 'upper' || method === 'toUpperCase') return target.toUpperCase();
      if (method === 'split') return target.split(String(args[0] ?? ' '));
      if (method === 'join' && Array.isArray(args[0])) return args[0].map(String).join(target);
      if (method === 'length') return target.length;
    }
    throw new Error(`AttributeError at line ${line}: unsupported method '${method}'`);
  }

  invokeCallable(callee: SandboxVal, args: SandboxVal[], line: number): SandboxVal {
    if (!isSandboxFn(callee)) {
      throw new Error(`TypeError at line ${line}: object is not callable`);
    }

    if (callee.name.startsWith('__builtin_')) {
      const fn = callee.name.replace('__builtin_', '');
      switch (fn) {
        case 'print': {
          this.stdout.push(args.map((a) => this.formatVal(a)).join(' '));
          return null;
        }
        case 'len': {
          const v = args[0];
          if (Array.isArray(v) || typeof v === 'string') return v.length;
          if (v && typeof v === 'object') return Object.keys(v).length;
          throw new Error(`TypeError at line ${line}: object has no len()`);
        }
        case 'sum': {
          const arr = args[0];
          if (!Array.isArray(arr)) throw new Error(`TypeError at line ${line}: sum() expects a list`);
          return arr.reduce<number>((acc, item) => acc + Number(item), 0);
        }
        case 'min': {
          const arr = Array.isArray(args[0]) ? args[0] : args;
          if (arr.length === 0) throw new Error(`ValueError at line ${line}: min() arg is empty`);
          return Math.min(...arr.map(Number));
        }
        case 'max': {
          const arr = Array.isArray(args[0]) ? args[0] : args;
          if (arr.length === 0) throw new Error(`ValueError at line ${line}: max() arg is empty`);
          return Math.max(...arr.map(Number));
        }
        case 'abs':
          return Math.abs(Number(args[0] ?? 0));
        case 'round':
          return Number(Number(args[0] ?? 0).toFixed(Number(args[1] ?? 0)));
        case 'int':
          return Math.trunc(Number(args[0] ?? 0));
        case 'float':
          return Number(args[0] ?? 0);
        case 'str':
          return this.formatVal(args[0] ?? '');
        case 'bool':
          return this.isTruthy(args[0] ?? false);
        case 'list':
          return Array.isArray(args[0]) ? [...args[0]] : [];
        case 'sorted':
          if (!Array.isArray(args[0])) return [];
          return [...args[0]].sort((a, b) => Number(a) - Number(b));
        case 'range': {
          let start = 0;
          let stop = 0;
          let step = 1;
          if (args.length === 1) {
            stop = Number(args[0]);
          } else if (args.length >= 2) {
            start = Number(args[0]);
            stop = Number(args[1]);
            if (args.length >= 3) step = Number(args[2]) || 1;
          }
          const out: number[] = [];
          for (let k = start; step > 0 ? k < stop : k > stop; k += step) {
            out.push(k);
            if (out.length > 5000) break;
          }
          return out;
        }
        case 'input':
          return this.stdinLines[this.stdinIdx++] ?? '';
      }
    }

    if (callee.name.startsWith('__math_')) {
      const fn = callee.name.replace('__math_', '');
      if (fn === 'max') return Math.max(...args.map(Number));
      if (fn === 'min') return Math.min(...args.map(Number));
      if (fn === 'abs') return Math.abs(Number(args[0] ?? 0));
    }

    if (this.depth > 200) {
      throw new Error(`RecursionError at line ${line}: maximum recursion depth exceeded`);
    }

    this.depth++;
    const localEnv: Env = { vars: new Map(), parent: callee.closure };
    callee.params.forEach((p, idx) => {
      localEnv.vars.set(p, args[idx] ?? null);
    });

    try {
      this.execBlock(callee.body, localEnv);
      return null;
    } catch (sig) {
      if (sig instanceof ReturnSignal) {
        return sig.value;
      }
      throw sig;
    } finally {
      this.depth--;
    }
  }

  execBlock(stmts: Stmt[], env: Env): void {
    for (const stmt of stmts) {
      this.tick(stmt.line);
      switch (stmt.kind) {
        case 'func': {
          env.vars.set(stmt.name, {
            __fn: true,
            name: stmt.name,
            params: stmt.params,
            body: stmt.body,
            closure: env,
          });
          break;
        }
        case 'return': {
          const val = stmt.expr ? this.evalExpr(stmt.expr, env, stmt.line) : null;
          throw new ReturnSignal(val);
        }
        case 'break':
          throw new BreakSignal();
        case 'continue':
          throw new ContinueSignal();
        case 'assign': {
          const rhs = this.evalExpr(stmt.expr, env, stmt.line);
          if (stmt.op === '=') {
            setVar(env, stmt.target, rhs, stmt.isDecl);
          } else {
            const cur = getVar(env, stmt.target).value;
            const a = Number(cur ?? 0);
            const b = Number(rhs ?? 0);
            const next =
              stmt.op === '+='
                ? Array.isArray(cur)
                  ? [...cur, ...(Array.isArray(rhs) ? rhs : [rhs])]
                  : typeof cur === 'string'
                  ? cur + String(rhs)
                  : a + b
                : stmt.op === '-='
                ? a - b
                : stmt.op === '*='
                ? a * b
                : b === 0
                ? (() => {
                    throw new Error(`ZeroDivisionError at line ${stmt.line}: division by zero`);
                  })()
                : a / b;
            setVar(env, stmt.target, next);
          }
          break;
        }
        case 'expr': {
          this.evalExpr(stmt.expr, env, stmt.line);
          break;
        }
        case 'if': {
          for (const br of stmt.branches) {
            if (br.cond === null || this.isTruthy(this.evalExpr(br.cond, env, stmt.line))) {
              this.execBlock(br.body, env);
              break;
            }
          }
          break;
        }
        case 'for_in': {
          const iter = this.evalExpr(stmt.iterExpr, env, stmt.line);
          const list = Array.isArray(iter)
            ? iter
            : typeof iter === 'string'
            ? iter.split('')
            : [];
          for (const item of list) {
            this.tick(stmt.line);
            env.vars.set(stmt.varName, item);
            try {
              this.execBlock(stmt.body, env);
            } catch (sig) {
              if (sig instanceof BreakSignal) break;
              if (sig instanceof ContinueSignal) continue;
              throw sig;
            }
          }
          break;
        }
        case 'for_c': {
          const loopEnv: Env = { vars: new Map(), parent: env };
          if (stmt.init) {
            const initStmts = parseCStyleStatements([stmt.init + ';'], stmt.line);
            this.execBlock(initStmts, loopEnv);
          }
          while (!stmt.cond || this.isTruthy(this.evalExpr(stmt.cond, loopEnv, stmt.line))) {
            this.tick(stmt.line);
            try {
              this.execBlock(stmt.body, loopEnv);
            } catch (sig) {
              if (sig instanceof BreakSignal) break;
              if (sig instanceof ContinueSignal) {
                // fall through to step
              } else {
                throw sig;
              }
            }
            if (stmt.step) {
              const stepStmts = parseCStyleStep(stmt.step, stmt.line);
              this.execBlock(stepStmts, loopEnv);
            }
          }
          break;
        }
        case 'while': {
          while (this.isTruthy(this.evalExpr(stmt.cond, env, stmt.line))) {
            this.tick(stmt.line);
            try {
              this.execBlock(stmt.body, env);
            } catch (sig) {
              if (sig instanceof BreakSignal) break;
              if (sig instanceof ContinueSignal) continue;
              throw sig;
            }
          }
          break;
        }
      }
    }
  }
}

function parsePython(code: string): Stmt[] {
  const rawLines = code.split('\n');
  const lines: Array<{ line: number; indent: number; text: string }> = [];

  for (let idx = 0; idx < rawLines.length; idx++) {
    const raw = rawLines[idx];
    const strippedComment = raw.replace(/#(?=(?:[^"'\\]|\\.|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')*$).*$/, '');
    if (!strippedComment.trim()) continue;
    const indentMatch = strippedComment.match(/^(\s*)/);
    const indent = indentMatch ? indentMatch[1].replace(/\t/g, '    ').length : 0;
    lines.push({ line: idx + 1, indent, text: strippedComment.trim() });
  }

  function parseBlock(startIdx: number, minIndent: number): { stmts: Stmt[]; nextIdx: number } {
    const stmts: Stmt[] = [];
    let i = startIdx;

    while (i < lines.length) {
      const cur = lines[i];
      if (cur.indent < minIndent) break;

      if (cur.text.startsWith('import ') || cur.text.startsWith('from ')) {
        i++;
        continue;
      }

      // def name(params):
      const defMatch = cur.text.match(/^def\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)]*)\)\s*:$/);
      if (defMatch) {
        const params = defMatch[2]
          .split(',')
          .map((p) => p.trim().split(':')[0].split('=')[0].trim())
          .filter(Boolean);
        const bodyIndent = lines[i + 1]?.indent ?? cur.indent + 4;
        const inner = parseBlock(i + 1, bodyIndent > cur.indent ? bodyIndent : cur.indent + 1);
        stmts.push({ kind: 'func', line: cur.line, name: defMatch[1], params, body: inner.stmts });
        i = inner.nextIdx;
        continue;
      }

      // if / elif / else
      const ifMatch = cur.text.match(/^if\s+(.+):$/);
      if (ifMatch) {
        const branches: Array<{ cond: string | null; body: Stmt[] }> = [];
        const bodyIndent = lines[i + 1]?.indent ?? cur.indent + 4;
        const firstInner = parseBlock(i + 1, bodyIndent > cur.indent ? bodyIndent : cur.indent + 1);
        branches.push({ cond: ifMatch[1], body: firstInner.stmts });
        i = firstInner.nextIdx;

        while (i < lines.length && lines[i].indent === cur.indent) {
          const elifMatch = lines[i].text.match(/^elif\s+(.+):$/);
          const elseMatch = lines[i].text.match(/^else\s*:$/);
          if (elifMatch) {
            const bInd = lines[i + 1]?.indent ?? cur.indent + 4;
            const inner = parseBlock(i + 1, bInd > cur.indent ? bInd : cur.indent + 1);
            branches.push({ cond: elifMatch[1], body: inner.stmts });
            i = inner.nextIdx;
          } else if (elseMatch) {
            const bInd = lines[i + 1]?.indent ?? cur.indent + 4;
            const inner = parseBlock(i + 1, bInd > cur.indent ? bInd : cur.indent + 1);
            branches.push({ cond: null, body: inner.stmts });
            i = inner.nextIdx;
            break;
          } else {
            break;
          }
        }
        stmts.push({ kind: 'if', line: cur.line, branches });
        continue;
      }

      // for x in iter:
      const forMatch = cur.text.match(/^for\s+([a-zA-Z_][a-zA-Z0-9_]*)\s+in\s+(.+):$/);
      if (forMatch) {
        const bInd = lines[i + 1]?.indent ?? cur.indent + 4;
        const inner = parseBlock(i + 1, bInd > cur.indent ? bInd : cur.indent + 1);
        stmts.push({
          kind: 'for_in',
          line: cur.line,
          varName: forMatch[1],
          iterExpr: forMatch[2],
          body: inner.stmts,
        });
        i = inner.nextIdx;
        continue;
      }

      // while cond:
      const whileMatch = cur.text.match(/^while\s+(.+):$/);
      if (whileMatch) {
        const bInd = lines[i + 1]?.indent ?? cur.indent + 4;
        const inner = parseBlock(i + 1, bInd > cur.indent ? bInd : cur.indent + 1);
        stmts.push({ kind: 'while', line: cur.line, cond: whileMatch[1], body: inner.stmts });
        i = inner.nextIdx;
        continue;
      }

      if (cur.text === 'break') {
        stmts.push({ kind: 'break', line: cur.line });
        i++;
        continue;
      }
      if (cur.text === 'continue') {
        stmts.push({ kind: 'continue', line: cur.line });
        i++;
        continue;
      }
      if (cur.text === 'return' || cur.text.startsWith('return ')) {
        stmts.push({ kind: 'return', line: cur.line, expr: cur.text.slice(6).trim() });
        i++;
        continue;
      }

      const assignMatch = cur.text.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*(\+=|-=|\*=|\/=|=)\s*(.+)$/);
      if (assignMatch && !cur.text.includes('==')) {
        stmts.push({
          kind: 'assign',
          line: cur.line,
          target: assignMatch[1],
          op: assignMatch[2],
          expr: assignMatch[3],
        });
        i++;
        continue;
      }

      stmts.push({ kind: 'expr', line: cur.line, expr: cur.text });
      i++;
    }

    return { stmts, nextIdx: i };
  }

  return parseBlock(0, 0).stmts;
}

function parseCStyleStep(step: string, line: number): Stmt[] {
  const s = step.trim();
  if (s.endsWith('++')) {
    const v = s.slice(0, -2).trim();
    return [{ kind: 'assign', line, target: v, op: '+=', expr: '1' }];
  }
  if (s.endsWith('--')) {
    const v = s.slice(0, -2).trim();
    return [{ kind: 'assign', line, target: v, op: '-=', expr: '1' }];
  }
  if (s.startsWith('++')) {
    const v = s.slice(2).trim();
    return [{ kind: 'assign', line, target: v, op: '+=', expr: '1' }];
  }
  return parseCStyleStatements([s + ';'], line);
}

function parseCStyleStatements(rawLines: string[], startLine = 1): Stmt[] {
  const joined = rawLines
    .map((l, idx) => ({ line: startLine + idx, text: l.replace(/\/\/.*$/, '').trim() }))
    .filter(
      (l) =>
        l.text &&
        !l.text.startsWith('#include') &&
        !l.text.startsWith('using namespace') &&
        !l.text.startsWith('import ') &&
        !l.text.startsWith('package ')
    );

  // Strip class Wrapper { ... } for Java if present
  const textAll = joined.map((j) => j.text).join('\n');

  // Tokenize at statement/block level by characters while preserving line numbers
  let idx = 0;
  const srcLines = rawLines;

  function findLineAtOffset(offset: number): number {
    let count = 1;
    for (let k = 0; k < offset && k < fullSrc.length; k++) {
      if (fullSrc[k] === '\n') count++;
    }
    return count;
  }

  const fullSrc = srcLines
    .map((l) => l.replace(/\/\/.*$/, ''))
    .join('\n');

  function skipWsAndPreproc() {
    while (idx < fullSrc.length) {
      while (idx < fullSrc.length && /\s/.test(fullSrc[idx])) idx++;
      if (
        fullSrc.slice(idx).startsWith('#include') ||
        fullSrc.slice(idx).startsWith('using namespace') ||
        fullSrc.slice(idx).startsWith('import ') ||
        fullSrc.slice(idx).startsWith('package ')
      ) {
        while (idx < fullSrc.length && fullSrc[idx] !== '\n') idx++;
        continue;
      }
      if (fullSrc.slice(idx, idx + 2) === '/*') {
        const end = fullSrc.indexOf('*/', idx + 2);
        idx = end === -1 ? fullSrc.length : end + 2;
        continue;
      }
      break;
    }
  }

  function readUntil(chars: string[]): { text: string; delim: string } {
    let depthParen = 0;
    let depthBracket = 0;
    let depthBrace = 0;
    let inStr: string | null = null;
    let out = '';
    while (idx < fullSrc.length) {
      const ch = fullSrc[idx];
      if (inStr) {
        out += ch;
        if (ch === '\\' && idx + 1 < fullSrc.length) {
          idx++;
          out += fullSrc[idx];
        } else if (ch === inStr) {
          inStr = null;
        }
        idx++;
        continue;
      }
      if (ch === '"' || ch === "'") {
        inStr = ch;
        out += ch;
        idx++;
        continue;
      }

      if (ch === ')' && depthParen > 0) {
        depthParen--;
        out += ch;
        idx++;
        continue;
      }
      if (ch === ']' && depthBracket > 0) {
        depthBracket--;
        out += ch;
        idx++;
        continue;
      }
      if (ch === '}' && depthBrace > 0) {
        depthBrace--;
        out += ch;
        idx++;
        continue;
      }

      if (depthParen === 0 && depthBracket === 0 && depthBrace === 0 && chars.includes(ch)) {
        idx++;
        return { text: out.trim(), delim: ch };
      }

      if (ch === '(') depthParen++;
      else if (ch === '[') depthBracket++;
      else if (ch === '{') depthBrace++;

      out += ch;
      idx++;
    }
    return { text: out.trim(), delim: '' };
  }

  function parseBody(): Stmt[] {
    const stmts: Stmt[] = [];
    while (idx < fullSrc.length) {
      skipWsAndPreproc();
      if (idx >= fullSrc.length) break;
      if (fullSrc[idx] === '}') {
        idx++;
        break;
      }
      const stmtLine = findLineAtOffset(idx);

      // Class declaration (Java)
      if (/^(public\s+)?class\s+[a-zA-Z_][a-zA-Z0-9_]*\s*\{/.test(fullSrc.slice(idx))) {
        readUntil(['{']);
        const inner = parseBody();
        stmts.push(...inner);
        continue;
      }

      // Function declaration: [public static] <type> <name>(<params>) {
      const fnLookahead = fullSrc
        .slice(idx)
        .match(
          /^(?:(?:public|private|protected|static|final)\s+)*(?:int|long|double|float|bool|boolean|void|String|string|auto|vector<[^>]+>)\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)]*)\)\s*\{/
        );
      if (fnLookahead) {
        readUntil(['{']);
        const params = fnLookahead[2]
          .split(',')
          .map((p) => {
            const cleaned = p.replace(/\[\]/g, '').trim();
            const parts = cleaned.split(/\s+/);
            return parts[parts.length - 1] ?? '';
          })
          .filter(Boolean);
        const body = parseBody();
        stmts.push({ kind: 'func', line: stmtLine, name: fnLookahead[1], params, body });
        continue;
      }

      // for (...) { ... }
      if (/^for\s*\(/.test(fullSrc.slice(idx))) {
        readUntil(['(']);
        const header = readUntil([')']).text;
        readUntil(['{']);
        const body = parseBody();
        const [init = '', cond = '', step = ''] = header.split(';').map((s) => s.trim());
        stmts.push({ kind: 'for_c', line: stmtLine, init, cond, step, body });
        continue;
      }

      // while (...) { ... }
      if (/^while\s*\(/.test(fullSrc.slice(idx))) {
        readUntil(['(']);
        const cond = readUntil([')']).text;
        readUntil(['{']);
        const body = parseBody();
        stmts.push({ kind: 'while', line: stmtLine, cond, body });
        continue;
      }

      // if (...) { ... }
      if (/^if\s*\(/.test(fullSrc.slice(idx))) {
        const branches: Array<{ cond: string | null; body: Stmt[] }> = [];
        readUntil(['(']);
        const cond = readUntil([')']).text;
        readUntil(['{']);
        branches.push({ cond, body: parseBody() });

        while (true) {
          skipWsAndPreproc();
          if (/^else\s+if\s*\(/.test(fullSrc.slice(idx))) {
            readUntil(['(']);
            const eCond = readUntil([')']).text;
            readUntil(['{']);
            branches.push({ cond: eCond, body: parseBody() });
          } else if (/^else\s*\{/.test(fullSrc.slice(idx))) {
            readUntil(['{']);
            branches.push({ cond: null, body: parseBody() });
            break;
          } else {
            break;
          }
        }
        stmts.push({ kind: 'if', line: stmtLine, branches });
        continue;
      }

      // Single statement up to ;
      const { text } = readUntil([';', '}']);
      if (!text) continue;

      if (text === 'break') {
        stmts.push({ kind: 'break', line: stmtLine });
        continue;
      }
      if (text === 'continue') {
        stmts.push({ kind: 'continue', line: stmtLine });
        continue;
      }
      if (text === 'return' || text.startsWith('return ')) {
        stmts.push({ kind: 'return', line: stmtLine, expr: text.slice(6).trim() });
        continue;
      }

      // Typed declaration: int arr[] = {1, 2, 3} OR int[] arr = new int[]{...} OR int total = 0
      const declMatch = text.match(
        /^(?:int|long|double|float|bool|boolean|String|string|auto|var|const\s+int|vector<[^>]+>)(?:\[\])?\s+([a-zA-Z_][a-zA-Z0-9_]*)(?:\[\])?\s*=\s*(.+)$/
      );
      if (declMatch) {
        let rhs = declMatch[2].trim();
        rhs = rhs.replace(/^new\s+\w+\[\]\s*/, '');
        stmts.push({
          kind: 'assign',
          line: stmtLine,
          target: declMatch[1],
          op: '=',
          expr: rhs,
          isDecl: true,
        });
        continue;
      }

      // Untyped assignment
      const assignMatch = text.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*(\+=|-=|\*=|\/=|=)\s*(.+)$/);
      if (assignMatch && !text.includes('==')) {
        stmts.push({
          kind: 'assign',
          line: stmtLine,
          target: assignMatch[1],
          op: assignMatch[2],
          expr: assignMatch[3],
        });
        continue;
      }

      // Increment/decrement statement
      if (text.endsWith('++') || text.endsWith('--')) {
        stmts.push(...parseCStyleStep(text, stmtLine));
        continue;
      }

      stmts.push({ kind: 'expr', line: stmtLine, expr: text });
    }
    return stmts;
  }

  void textAll;
  return parseBody();
}

async function executeInSafeAstSandbox(
  code: string,
  language: 'python' | 'cpp' | 'java',
  stdin: string,
  testCases: TestCase[]
): Promise<ExecutionResult> {
  const start = performance.now();
  const runtime = new SandboxRuntime(language, stdin);
  const globalEnv: Env = { vars: new Map() };

  let topLevelError: string | null = null;
  let unsupportedNotice: string | undefined;

  try {
    const ast =
      language === 'python'
        ? parsePython(code)
        : parseCStyleStatements(code.split('\n'), 1);

    runtime.execBlock(ast, globalEnv);

    // For C++ / Java, auto-invoke main() if defined and nothing printed yet
    const mainEntry = getVar(globalEnv, 'main');
    if ((language === 'cpp' || language === 'java') && mainEntry.found) {
      runtime.invokeCallable(mainEntry.value, [], 1);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    topLevelError = msg;
    if (msg.includes('is not defined in sandbox scope') || msg.includes('unsupported method')) {
      unsupportedNotice =
        'Code references a construct outside the built-in safe browser sandbox. Core logic and bounds checks ran up to that line.';
    }
  }

  const testResults: TestCaseResult[] = [];
  for (const tc of testCases) {
    const t0 = performance.now();
    try {
      const val = runtime.evalExpr(tc.input, globalEnv, 1);
      const actualStr = runtime.formatVal(val);
      testResults.push({
        id: tc.id,
        name: tc.name,
        passed: outputsMatch(actualStr, tc.expectedOutput),
        expected: tc.expectedOutput,
        actual: actualStr,
        durationMs: Math.max(1, Math.round(performance.now() - t0)),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      testResults.push({
        id: tc.id,
        name: tc.name,
        passed: false,
        expected: tc.expectedOutput,
        actual: '',
        error: msg,
        durationMs: Math.max(1, Math.round(performance.now() - t0)),
      });
    }
  }

  const success = !topLevelError && testResults.every((t) => !t.error);
  const allPassed =
    success && (testResults.length === 0 || testResults.every((t) => t.passed));

  return {
    success,
    allPassed,
    stdout: runtime.stdout.join('\n'),
    stderr: topLevelError ?? '',
    durationMs: Math.max(1, Math.round(performance.now() - start)),
    engine: 'safe-ast-sandbox',
    testResults,
    unsupportedNotice,
  };
}

export async function executeCodeSafely(params: {
  code: string;
  language: Language;
  stdin?: string;
  testCases?: TestCase[];
}): Promise<ExecutionResult> {
  const { code, language, stdin = '', testCases = [] } = params;
  if (language === 'javascript') {
    return executeJavaScriptInWorker(code, stdin, testCases);
  }
  return executeInSafeAstSandbox(code, language, stdin, testCases);
}
