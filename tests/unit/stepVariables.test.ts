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

  it('emphasizes the changing variable for each semantic operation', () => {
    const find = (type: string) => selectStepVariables(steps.find((step) => step.type === type)!);
    expect(find('read').map(({ name }) => name)).toContain('currentChar');
    expect(find('expand').map(({ name }) => name)).toContain('window[char]');
    expect(find('match').map(({ name }) => name)).toContain('valid');
    expect(find('compare').map(({ name }) => name)).toContain('candidate');
    expect(find('move-left').map(({ name }) => name)).toContain('left');
    expect(find('complete').map(({ name }) => name)).toContain('result');
  });
});
