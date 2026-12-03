import { describe, expect, it } from 'vitest';
import { algorithmCodes } from '../../src/data/algorithmCode';
import { generateMinWindowSteps } from '../../src/algorithm/minWindowSteps';

const EXPECTED_LINE: Record<string, Record<string, RegExp>> = {
  javascript: {
    read: /const c = s\[right\]/,
    advance: /right\+\+/,
    skip: /if \(need\.has\(c\)\)/,
    expand: /window\.set\(c/,
    match: /valid\+\+/,
    compare: /if \(right - left < minLen\)/,
    found: /start = left/,
    'move-left': /left\+\+/,
    shrink: /window\.set\(d/,
    invalidate: /valid--/,
    complete: /return minLen === Infinity/,
  },
  python: {
    read: /c = s\[right\]/,
    advance: /right \+= 1/,
    skip: /if c in need/,
    expand: /window\[c\] \+= 1/,
    match: /valid \+= 1/,
    compare: /if right - left < min_len/,
    found: /start = left/,
    'move-left': /left \+= 1/,
    shrink: /window\[d\] -= 1/,
    invalidate: /valid -= 1/,
    complete: /return "" if min_len/,
  },
  java: {
    read: /char c = s\.charAt\(right\)/,
    advance: /right\+\+/,
    skip: /if \(need\.containsKey\(c\)\)/,
    expand: /window\.put\(c/,
    match: /valid\+\+/,
    compare: /if \(right - left < minLen\)/,
    found: /start = left/,
    'move-left': /left\+\+/,
    shrink: /window\.put\(d/,
    invalidate: /valid--/,
    complete: /return minLen == Integer\.MAX_VALUE/,
  },
  golang: {
    read: /c := s\[right\]/,
    advance: /right\+\+/,
    skip: /if _, ok := need\[c\]; ok/,
    expand: /window\[c\]\+\+/,
    match: /valid\+\+/,
    compare: /if right-left < minLen/,
    found: /start = left/,
    'move-left': /left\+\+/,
    shrink: /window\[d\]--/,
    invalidate: /valid--/,
    complete: /return s\[start : start\+minLen\]/,
  },
};

describe('algorithm step code highlighting', () => {
  it('maps every emitted step type to a real semantic line in all languages', () => {
    const steps = generateMinWindowSteps('AABX', 'AB');
    const types = new Set(steps.map((step) => step.type));

    for (const [language, code] of Object.entries(algorithmCodes)) {
      const expectations = EXPECTED_LINE[language];
      for (const type of types) {
        const lineNumber = code.stepToActiveLine[type];
        expect(lineNumber, `${language}.${type} has an active line`).toBeDefined();
        const line = code.lines[lineNumber - 1]?.code.trim();
        expect(line, `${language}.${type} line ${lineNumber}`).toBeDefined();
        expect(line, `${language}.${type} line ${lineNumber}`).toMatch(expectations[type]);
      }
    }
  });
});
