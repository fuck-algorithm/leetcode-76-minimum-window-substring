import { describe, expect, it } from 'vitest';
import { generateMinWindowSteps } from '../../src/algorithm/minWindowSteps';
import { selectStepVariables } from '../../src/algorithm/stepVariables';

describe('selectStepVariables', () => {
  const steps = generateMinWindowSteps('AABX', 'AB');

  it('limits each step to four operation-relevant variables', () => {
    for (const step of steps) {
      const watched = selectStepVariables(step);
      expect(watched.length).toBeLessThanOrEqual(4);
      expect(new Set(watched.map(({ name }) => name)).size).toBe(watched.length);
      expect(watched.every(({ value }) => value !== undefined)).toBe(true);
    }
  });

  it('explains what the values mean and what action follows', () => {
    const find = (type: string) => selectStepVariables(steps.find((step) => step.type === type)!);
    expect(find('read').find(({ name }) => name === '正在看')?.value).toContain('s[');
    expect(find('expand').map(({ name }) => name)).toContain('窗口');
    expect(find('match').map(({ name }) => name)).toContain('已满足的字符种类');
    expect(find('compare').find(({ name }) => name === '判断')?.value).toContain('保存');
    expect(find('move-left').find(({ name }) => name === '移出前 → 后')?.value).toBe('2 → 1 / 1');
    expect(find('move-left').find(({ name }) => name === '覆盖结果')?.value).toContain('仍满足');
    expect(find('complete').find(({ name }) => name === '最终答案')?.value).toContain('A');
  });
});
