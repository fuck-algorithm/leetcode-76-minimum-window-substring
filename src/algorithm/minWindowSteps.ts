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
 * 节奏约定：读取与计入/越过分开成步；窗口覆盖后依次是
 * 「比较候选 → 记录答案（可能省略）→ 移出左端」，让指针、频次变化逐帧可见。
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
    operation: '初始化需求',
    narration: `把 t = "${t}" 拆成 ${need.size} 份需求：${[...need.entries()].map(([c, n]) => `${c} 要 ${n} 个`).join('、')}。窗口还是空的，valid = 0/${need.size}。`,
  });

  while (right < s.length) {
    const char = s[right];

    const index = right;
    const isRelevant = need.has(char);
    addStep({
      type: 'read',
      operation: '读取右端字符',
      narration: `R 指向 s[${index}]="${char}"；先检查它是否属于 t 的需求，再决定计入还是越过。`,
      currentChar: char,
      currentIndex: index,
    });

    if (!isRelevant) {
      addStep({
        type: 'skip',
        operation: '判定为非目标字符',
        narration: `s[${index}]="${char}" 不在 need 中；它不会改变窗口频次或 valid，下一步让 R 越过它。`,
        currentChar: char,
        currentIndex: index,
        skipped: { from: index, to: index },
      });
      right++;
      addStep({
        type: 'advance',
        operation: 'R 越过非目标字符',
        narration: `R 从 ${index} 移到 ${right}；s[${index}]="${char}" 留在已扫描区域，窗口计数不变。`,
        currentChar: char,
        currentIndex: index,
      });
      continue;
    }

    right++;
    addStep({
      type: 'advance',
      operation: 'R 前进一格',
      narration: `s[${index}]="${char}" 属于 need；R 从 ${index} 移到 ${right}，接下来更新窗口频次。`,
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
      operation: wasMatched ? '加入冗余副本' : '增加窗口频次',
      narration: `把 s[${index}]="${char}" 计入窗口，${char} 的频次从 ${before} 变为 ${after}；valid 仍为 ${valid}/${need.size}。`,
      currentChar: char,
      currentIndex: index,
      delta: { char, before, after, required },
    });

    if (!wasMatched && nowMatched) {
      valid++;
      addStep({
        type: 'match',
        operation: '该字符需求达标',
        narration: `${char} 的窗口频次达到需求 ${required}，把这一类字符计入 valid；valid 现在是 ${valid}/${need.size}。`,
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
        operation: improves ? '候选更短' : '候选不优',
        narration: improves
          ? `窗口 [${left}, ${right}) = "${candidateText}" 已覆盖 t，长度 ${candidateLength}${previousBest ? ` < 历史最优 ${previousBest.length}` : '，此前还没有答案'}，值得记录。`
          : `窗口 [${left}, ${right}) = "${candidateText}" 已覆盖 t，但长度 ${candidateLength} 不小于历史最优 ${previousBest!.length}，跳过不记。`,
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
          operation: '记录最短答案',
          narration: `记下答案：start = ${start}、minLen = ${minLen}，最优子串 "${candidateText}"。接着移走左端字符，看还能不能更短。`,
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
        operation: 'L 前进一格',
        narration: `决定尝试缩短窗口，L 从 ${removedIndex} 移到 ${left}；现在处理刚离开左边界的 s[${removedIndex}]="${removed}"。`,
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
          operation: '减少窗口频次',
          narration: `从窗口计数中减去 s[${removedIndex}]="${removed}"；${removed} 的频次从 ${before} 变为 ${after}，valid 暂为 ${valid}/${need.size}。`,
          currentChar: removed,
          currentIndex: removedIndex,
          delta,
        });
      } else {
        addStep({
          type: 'shrink',
          operation: '移出无关字符',
          narration: `s[${removedIndex}]="${removed}" 不在 need 中；L 已前进，窗口频次与 valid 都不变。`,
          currentChar: removed,
          currentIndex: removedIndex,
        });
      }

      if (brokeCoverage) {
        valid--;
        addStep({
          type: 'invalidate',
          operation: '覆盖条件失效',
          narration: `移出后 ${removed} 只有 ${after}/${required} 个，低于需求；valid 降到 ${valid}/${need.size}，窗口不再覆盖 t。`,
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
    operation: result ? '返回最短答案' : '没有覆盖子串',
    narration: result
      ? `扫描结束：最短覆盖子串是 s[${start}..${start + minLen}) = "${result}"，长度 ${minLen}，R 与 L 各只走了一遍 s。`
      : `扫描结束仍未让 valid 达到 ${need.size}；s 中不存在覆盖 t 全部字符的子串，返回空串。`,
    result,
  });

  return steps;
}
