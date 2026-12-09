export interface DiffRow {
  type: 'unchanged' | 'added' | 'removed' | 'modified';
  leftLineNumber: number | null;
  rightLineNumber: number | null;
  leftText: string;
  rightText: string;
}

export function computeSideBySideDiff(original: string, fixed: string): DiffRow[] {
  const a = original.split('\n');
  const b = fixed.split('\n');
  const m = a.length;
  const n = b.length;

  // LCS dynamic programming table
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  type Op = { kind: 'same' | 'del' | 'ins'; text: string; leftNum?: number; rightNum?: number };
  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      ops.push({ kind: 'same', text: a[i], leftNum: i + 1, rightNum: j + 1 });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ kind: 'del', text: a[i], leftNum: i + 1 });
      i++;
    } else {
      ops.push({ kind: 'ins', text: b[j], rightNum: j + 1 });
      j++;
    }
  }
  while (i < m) {
    ops.push({ kind: 'del', text: a[i], leftNum: i + 1 });
    i++;
  }
  while (j < n) {
    ops.push({ kind: 'ins', text: b[j], rightNum: j + 1 });
    j++;
  }

  // Pair adjacent del + ins into side-by-side modified rows for compact alignment
  const rows: DiffRow[] = [];
  let idx = 0;
  while (idx < ops.length) {
    const cur = ops[idx];
    if (cur.kind === 'same') {
      rows.push({
        type: 'unchanged',
        leftLineNumber: cur.leftNum ?? null,
        rightLineNumber: cur.rightNum ?? null,
        leftText: cur.text,
        rightText: cur.text,
      });
      idx++;
    } else if (cur.kind === 'del') {
      const dels: Op[] = [];
      while (idx < ops.length && ops[idx].kind === 'del') {
        dels.push(ops[idx]);
        idx++;
      }
      const ins: Op[] = [];
      while (idx < ops.length && ops[idx].kind === 'ins') {
        ins.push(ops[idx]);
        idx++;
      }
      const maxLen = Math.max(dels.length, ins.length);
      for (let k = 0; k < maxLen; k++) {
        const d = dels[k];
        const ad = ins[k];
        if (d && ad) {
          rows.push({
            type: 'modified',
            leftLineNumber: d.leftNum ?? null,
            rightLineNumber: ad.rightNum ?? null,
            leftText: d.text,
            rightText: ad.text,
          });
        } else if (d) {
          rows.push({
            type: 'removed',
            leftLineNumber: d.leftNum ?? null,
            rightLineNumber: null,
            leftText: d.text,
            rightText: '',
          });
        } else if (ad) {
          rows.push({
            type: 'added',
            leftLineNumber: null,
            rightLineNumber: ad.rightNum ?? null,
            leftText: '',
            rightText: ad.text,
          });
        }
      }
    } else {
      rows.push({
        type: 'added',
        leftLineNumber: null,
        rightLineNumber: cur.rightNum ?? null,
        leftText: '',
        rightText: cur.text,
      });
      idx++;
    }
  }

  return rows;
}
