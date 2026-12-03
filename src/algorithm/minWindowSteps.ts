export type StepType = 'init' | 'read' | 'advance' | 'skip' | 'expand' | 'match' | 'compare' | 'found' | 'move-left' | 'shrink' | 'invalidate' | 'complete';

/** 一步之内发生的字符频次变化，画布据此做“填入槽位 / 清空槽位”的动画。 */
export interface FrequencyDelta {
  char: string;
  /** 变化前窗口里该字符的个数 */
  before: number;
  /** 变化后窗口里该字符的个数 */
  after: number;
  /** 该字符在 t 中的需求个数 */
  required: number;
}

export interface AlgorithmStep {
  type: StepType;
  left: number;
  right: number;
  window: Map<string, number>;
  need: Map<string, number>;
  valid: number;
  minStart: number;
  minLen: number;
  description: string;
  operation: string;
  narration: string;
  currentChar?: string;
  currentIndex?: number;
  result?: string;
  anchorIds: string[];
  variables: {
    left: number;
    right: number;
    valid: number;
    start: number;
    minLen: number | string;
    currentChar?: string;
    source: string;
    windowStr: string;
    needStr: string;
  };
  /** 本步改变的字符频次（加入窗口或移出窗口） */
  delta?: FrequencyDelta;
  /** skip 步一次越过的索引区间（闭区间），用于在字符行上留痕 */
  skipped?: { from: number; to: number };
  /** compare / found 步的候选窗口 */
  candidate?: { start: number; length: number; text: string };
  /** 本步发生前的历史最优答案，用于“5 → 4”式的对照 */
  previousBest?: { start: number; length: number } | null;
  /** found 步：本次确实刷新了答案 */
  isNewBest?: boolean;
}

/** 把 Map 格式化为 {A:2, B:1}，只保留频次大于 0 的项。 */
export function formatFrequencyMap(map: Map<string, number>): string {
  const entries = Array.from(map.entries())
    .filter(([, count]) => count > 0)
    .map(([char, count]) => `${char}:${count}`);
  return entries.length ? `{${entries.join(', ')}}` : '{}';
}

/** 列出当前仍缺的字符与缺口，例如 “A（差 1）、C（差 1）”。 */
export function describeDeficits(need: Map<string, number>, window: Map<string, number>): string[] {
  const deficits: string[] = [];
  for (const [char, required] of need) {
    const count = window.get(char) ?? 0;
    if (count < required) deficits.push(`${char}（差 ${required - count}）`);
  }
  return deficits;
}

/**
 * 生成最小覆盖子串算法的教学步骤快照。
 *
 * 节奏约定：保留“读取字符”独立帧；非目标字符在越过帧同时留痕并移动 R，
 * 目标字符的指针、频次、valid 仍分步更新；覆盖后再比较候选并尝试收缩。
 */
export function generateMinWindowSteps(s: string, t: string): AlgorithmStep[] {
  if (!s || !t) return [];

  const steps: AlgorithmStep[] = [];
  const need = new Map<string, number>();
  for (const char of t) need.set(char, (need.get(char) || 0) + 1);

  const window = new Map<string, number>();
  let left = 0;
  let right = 0;
  let valid = 0;
  let start = -1;
  let minLen = Infinity;

  const addStep = (
    step: Pick<AlgorithmStep, 'type' | 'operation' | 'narration'> &
      Partial<Pick<AlgorithmStep, 'currentChar' | 'currentIndex' | 'result' | 'delta' | 'skipped' | 'candidate' | 'previousBest' | 'isNewBest'>>,
  ) => {
    const variables = {
      left,
      right,
      valid,
      start,
      minLen: minLen === Infinity ? '∞' : minLen,
      currentChar: step.currentChar,
      source: s,
      windowStr: formatFrequencyMap(window),
      needStr: formatFrequencyMap(need),
    };
    steps.push({
      ...step,
      description: step.narration,
      anchorIds: [step.type],
      variables,
      window: new Map(window),
      need: new Map(need),
      minStart: start,
      minLen,
      valid,
      left,
      right,
    });
  };

  addStep({
    type: 'init',
    operation: '先看目标要什么',
    narration: `目标是从 s 中找一段最短子串，至少包含：${[...need.entries()].map(([c, n]) => `${c} ${n} 个`).join('、')}。现在还没有收进任何字符。`,
  });

  while (right < s.length) {
    const char = s[right];

    const index = right;
    const isRelevant = need.has(char);
    addStep({
      type: 'read',
      operation: '看下一个字符',
      narration: `右边界 R 读到第 ${index + 1} 个字符“${char}”。先检查目标是否需要它，再决定是否纳入当前子串。`,
      currentChar: char,
      currentIndex: index,
    });

    if (!isRelevant) {
      right++;
      addStep({
        type: 'skip',
        operation: '跳过不需要的字符',
        narration: `“${char}”不是目标需要的字符，因此跳过，不放进当前子串；R 移到第 ${right + 1} 个位置，继续寻找缺少的字符。`,
        currentChar: char,
        currentIndex: index,
        skipped: { from: index, to: index },
      });
      continue;
    }

    right++;
    addStep({
      type: 'advance',
      operation: '把字符纳入当前子串',
      narration: `“${char}”是目标需要的字符；先把 R 移过它，让当前子串包含 s[${index}]，接着再增加它的计数。`,
      currentChar: char,
      currentIndex: index,
    });

    const required = need.get(char)!;
    const before = window.get(char) || 0;
    const after = before + 1;
    const wasMatched = before >= required;
    const nowMatched = after >= required;
    window.set(char, after);
    addStep({
      type: 'expand',
      operation: wasMatched ? '又找到一个多余字符' : '更新目标字符数量',
      narration: `当前子串中的“${char}”从 ${before} 个变成 ${after} 个。${wasMatched ? '需求早已满足，这是多余副本。' : nowMatched ? '这一类字符刚刚达到目标数量。' : `这一类字符还需要 ${required - after} 个。`}`,
      currentChar: char,
      currentIndex: index,
      delta: { char, before, after, required },
    });

    if (!wasMatched && nowMatched) {
      valid++;
      addStep({
        type: 'match',
        operation: '这种字符已经够了',
        narration: `“${char}”现在有 ${required} 个，达到目标数量；已满足目标的字符种类增加到 ${valid}/${need.size}。`,
        currentChar: char,
        currentIndex: index,
        delta: { char, before, after, required },
      });
    }

    while (valid === need.size) {
      const candidateLength = right - left;
      const candidateText = s.substring(left, right);
      const previousBest = minLen === Infinity ? null : { start, length: minLen };
      const improves = candidateLength < minLen;
      const candidate = { start: left, length: candidateLength, text: candidateText };

      addStep({
        type: 'compare',
        operation: improves ? '这段更短，先记下' : '这段不够短，保留旧答案',
        narration: improves
          ? `当前子串“${candidateText}”包含目标要求的所有字符，共 ${candidateLength} 个字符${previousBest ? `，比之前最短的 ${previousBest.length} 个更短` : '，这是第一个可行答案'}，先保存它。`
          : `当前子串“${candidateText}”虽然包含全部目标字符，但有 ${candidateLength} 个字符，不比已有的 ${previousBest!.length} 个更短，因此保留旧答案。`,
        currentChar: s[left],
        currentIndex: left,
        candidate,
        // 统一给出“这一步之前”的最优答案，供画布做“旧 6 → 新 5”对照
        previousBest,
        isNewBest: improves,
      });

      if (improves) {
        start = left;
        minLen = candidateLength;
        addStep({
          type: 'found',
          operation: '保存目前最短的一段',
          narration: `暂存当前最短答案“${candidateText}”，长度 ${minLen}。接下来从左边移走一个字符，看看能否再缩短。`,
          currentChar: s[left],
          currentIndex: left,
          candidate,
          previousBest,
          isNewBest: true,
        });
      }

      const removed = s[left];
      const removedIndex = left;
      const required = need.get(removed);
      const before = window.get(removed) || 0;
      const after = required === undefined ? before : before - 1;
      const delta = required === undefined ? undefined : { char: removed, before, after, required };
      left++;
      addStep({
        type: 'move-left',
        operation: '尝试从左边缩短',
        narration: `尝试缩短当前子串：左边界 L 移到第 ${left} 个字符，准备移出最左边的“${removed}”，检查它是否必需。`,
        currentChar: removed,
        currentIndex: removedIndex,
        delta,
      });

      let brokeCoverage = false;
      if (required !== undefined) {
        window.set(removed, after);
        brokeCoverage = before >= required && after < required;
        addStep({
          type: 'shrink',
          operation: '移除最左边的字符',
          narration: `移除最左边的“${removed}”后，它在当前子串中从 ${before} 个变为 ${after} 个；检查剩余数量是否还达到目标。`,
          currentChar: removed,
          currentIndex: removedIndex,
          delta,
        });
      } else {
        addStep({
          type: 'shrink',
          operation: '移除不需要的字符',
          narration: `s[${removedIndex}]="${removed}" 不在 need 中；L 已前进，窗口频次与 valid 都不变。`,
          currentChar: removed,
          currentIndex: removedIndex,
        });
      }

      if (brokeCoverage) {
        valid--;
        addStep({
          type: 'invalidate',
          operation: '目标字符不够了，停止缩短',
          narration: `移走“${removed}”后只剩 ${after} 个，少于目标需要的 ${required} 个；当前子串不再符合要求，停止向左缩短。`,
          currentChar: removed,
          currentIndex: removedIndex,
          delta,
        });
      }
    }

    // 即使本轮越过了非目标字符，也要在下一轮循环开头把它们作为 skip 记录。
  }

  const result = minLen === Infinity ? '' : s.substring(start, start + minLen);
  addStep({
    type: 'complete',
    operation: result ? '最短答案找到了' : '没有符合条件的子串',
    narration: result
      ? `扫描结束：最短覆盖子串是 s[${start}..${start + minLen}) = "${result}"，长度 ${minLen}，R 与 L 各只走了一遍 s。`
      : `扫描结束仍未让 valid 达到 ${need.size}；s 中不存在覆盖 t 全部字符的子串，返回空串。`,
    result,
  });

  return steps;
}
