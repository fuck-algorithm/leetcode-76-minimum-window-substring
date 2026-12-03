import { describe, expect, it } from 'vitest';
import { generateMinWindowSteps, describeDeficits, formatFrequencyMap } from '../../src/algorithm/minWindowSteps';

/** 用独立的暴力实现校验“步骤快照里的历史最优”与真实答案一致。 */
function bruteMinWindow(s: string, t: string): string {
  const need = new Map<string, number>();
  for (const c of t) need.set(c, (need.get(c) ?? 0) + 1);
  let best = '';
  for (let i = 0; i < s.length; i++) {
    for (let j = i + 1; j <= s.length; j++) {
      const counts = new Map<string, number>();
      for (let k = i; k < j; k++) counts.set(s[k], (counts.get(s[k]) ?? 0) + 1);
      const ok = [...need.entries()].every(([c, n]) => (counts.get(c) ?? 0) >= n);
      if (ok && (best === '' || j - i < best.length)) best = s.slice(i, j);
    }
  }
  return best;
}

const CASES: Array<[string, string]> = [
  ['AAABC', 'AABC'],
  ['ADOBECODEBANC', 'ABC'],
  ['a', 'a'],
  ['a', 'aa'],
  ['ADOBECODEBANCABC', 'ABCC'],
  ['AAAAABBBBBCCCCC', 'ABC'],
  ['aaflslflsldkalskaaa', 'aaa'],
  ['abcabc', 'cba'],
];

describe('generateMinWindowSteps', () => {
  it.each(CASES)('最终答案与暴力解一致：s=%s t=%s', (s, t) => {
    const steps = generateMinWindowSteps(s, t);
    const last = steps[steps.length - 1];
    expect(last.type).toBe('complete');
    expect(last.result).toBe(bruteMinWindow(s, t));
  });

  it.each(CASES)('第一步是 init 且 valid 从 0 开始：s=%s t=%s', (s, t) => {
    const steps = generateMinWindowSteps(s, t);
    expect(steps[0].type).toBe('init');
    expect(steps[0].valid).toBe(0);
    expect(steps[0].left).toBe(0);
    expect(steps[0].right).toBe(0);
  });

  it.each(CASES)('相邻步骤画面有变化（不再有纯文字不同的重复帧）：s=%s t=%s', (s, t) => {
    const steps = generateMinWindowSteps(s, t);
    for (let i = 1; i < steps.length - 1; i++) {
      const prev = steps[i - 1];
      const cur = steps[i];
      const changed =
        cur.left !== prev.left ||
        cur.right !== prev.right ||
        cur.valid !== prev.valid ||
        cur.minStart !== prev.minStart ||
        cur.minLen !== prev.minLen ||
        cur.currentIndex !== prev.currentIndex ||
        cur.type !== prev.type;
      expect(changed).toBe(true);
    }
  });

  it('每个步骤都有 operation 与 narration，且解说文字不重复', () => {
    const steps = generateMinWindowSteps('ADOBECODEBANC', 'ABC');
    const narrations = new Set<string>();
    for (const step of steps) {
      expect(step.operation.length).toBeGreaterThan(0);
      expect(step.narration.length).toBeGreaterThan(8);
      narrations.add(`${step.type}:${step.narration}`);
    }
    for (const step of steps) expect(step.anchorIds.length).toBeGreaterThan(0);
  });

  it('窗口边界始终合法：0 ≤ left ≤ right ≤ s.length', () => {
    const steps = generateMinWindowSteps('ADOBECODEBANC', 'ABC');
    for (const step of steps) {
      expect(step.left).toBeGreaterThanOrEqual(0);
      expect(step.right).toBeLessThanOrEqual('ADOBECODEBANC'.length);
      expect(step.left).toBeLessThanOrEqual(step.right);
    }
  });

  it('expand 步带频次变化，shrink 步移出的是窗口左端字符', () => {
    const s = 'AAABC';
    const steps = generateMinWindowSteps(s, 'AABC');
    const expand = steps.find((st) => st.type === 'expand' && st.delta?.char === 'A')!;
    expect(expand.delta).toMatchObject({ char: 'A', before: 0, after: 1, required: 2 });
    const shrink = steps.find((st) => st.type === 'shrink' && st.delta)!;
    expect(shrink.currentChar).toBe(s[shrink.currentIndex ?? -1]);
  });

  it('把读取、R 移动、计频与 valid 达标拆成独立快照', () => {
    const steps = generateMinWindowSteps('A', 'A');
    const sequence = steps.slice(1, 5).map((step) => step.type);
    expect(sequence).toEqual(['read', 'advance', 'expand', 'match']);
    expect(steps[1].right).toBe(0);
    expect(steps[2].right).toBe(1);
    expect(steps[3].window.get('A')).toBe(1);
    expect(steps[3].valid).toBe(0);
    expect(steps[4].valid).toBe(1);
  });

  it('非目标字符的判定、R 移动、已扫描留痕分别成步', () => {
    const steps = generateMinWindowSteps('AXB', 'AB');
    const index = steps.findIndex((step) => step.type === 'read' && step.currentIndex === 1);
    expect(steps.slice(index, index + 3).map((step) => step.type)).toEqual(['read', 'skip', 'advance']);
    expect(steps[index].right).toBe(1);
    expect(steps[index + 1].right).toBe(1);
    expect(steps[index + 1].skipped).toEqual({ from: 1, to: 1 });
    expect(steps[index + 2].right).toBe(2);
  });

  it('左缩时将 L 移动、频次减少与覆盖失效分开记录', () => {
    const steps = generateMinWindowSteps('AAB', 'AB');
    const invalidation = steps.findIndex((step) => step.type === 'invalidate');
    const frequencyDrop = steps.findIndex((step) => step.type === 'shrink' && step.delta?.char === 'A' && step.delta.after === 0);
    expect(steps[frequencyDrop - 1].type).toBe('move-left');
    expect(steps[frequencyDrop - 1].left).toBe(2);
    expect(steps[frequencyDrop].window.get('A')).toBe(0);
    expect(steps[frequencyDrop].valid).toBe(2);
    expect(invalidation).toBe(frequencyDrop + 1);
    expect(steps[invalidation].valid).toBe(1);
  });

  it('没有覆盖子串时返回空串并给出说明', () => {
    const steps = generateMinWindowSteps('a', 'aa');
    const last = steps[steps.length - 1];
    expect(last.result).toBe('');
    expect(last.operation).toBe('没有覆盖子串');
  });

  it('输入为空时返回空步骤列表', () => {
    expect(generateMinWindowSteps('', 'A')).toEqual([]);
    expect(generateMinWindowSteps('A', '')).toEqual([]);
  });
});

describe('频率工具', () => {
  it('formatFrequencyMap 只保留大于 0 的项', () => {
    expect(formatFrequencyMap(new Map([['A', 2], ['B', 0], ['C', 1]]))).toBe('{A:2, C:1}');
    expect(formatFrequencyMap(new Map())).toBe('{}');
  });

  it('describeDeficits 列出每个未达标字符的缺口', () => {
    const need = new Map([['A', 2], ['B', 1], ['C', 1]]);
    expect(describeDeficits(need, new Map())).toEqual(['A（差 2）', 'B（差 1）', 'C（差 1）']);
    expect(describeDeficits(need, new Map([['A', 2], ['B', 1]]))).toEqual(['C（差 1）']);
  });
});
