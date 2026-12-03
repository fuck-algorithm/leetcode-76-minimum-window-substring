import { AlgorithmStep } from '../../algorithm/minWindowSteps';

/** 字符行的四种状态，颜色之外还会配形状/角标，避免只靠颜色传达信息。 */
export type CellState = 'window' | 'best' | 'scanned' | 'skipped' | 'unread';

export interface CellDatum {
  index: number;
  char: string;
  state: CellState;
  /** 本步操作的焦点字符（读取 / 移出 / 比较） */
  focus: boolean;
  /** R 当前正在读取，尚未推进窗口边界 */
  reading: boolean;
  inWindow: boolean;
  inBest: boolean;
  /** 在窗口内、但该字符不在 t 中：移出它不会改变覆盖 */
  irrelevant: boolean;
  /** 窗口内同字符的第几个副本（1 起）；超出需求的副本标为冗余 */
  ordinal: number;
  redundant: boolean;
  /** 本步焦点字符上的动作气泡文字 */
  action?: string;
}

export interface BucketDatum {
  char: string;
  required: number;
  count: number;
  matched: boolean;
  changed: boolean;
  /** 本步频次变化：+1 收进一个、-1 移出一个 */
  delta: number;
  /** 移出后从达标跌落，需要提示“这一个不能移” */
  broke: boolean;
}

export type LeftDecision =
  | { kind: 'removable'; char: string; detail: string }
  | { kind: 'blocking'; char: string; detail: string }
  | { kind: 'irrelevant'; char: string; detail: string };

export interface AnswerDatum {
  bestText: string;
  bestRange: string;
  bestLength: number | null;
  candidateText: string;
  candidateRange: string;
  candidateLength: number | null;
  /** none：本步没有候选；improve：候选更短且已记录；reject：候选不更短 */
  verdict: 'none' | 'improve' | 'reject';
  previousLength: number | null;
}

export type TeachingPhase = '准备目标' | '向右收集' | '检查并记录' | '向左缩短' | '返回答案';

export interface ViewModel {
  s: string;
  t: string;
  step: AlgorithmStep;
  /** 当前处于算法的哪段流程，帮助观众保留全局路线图。 */
  phase: TeachingPhase;
  /** 教学层的当前窗口“接下来做什么”摘要，而不是泛化状态统计。 */
  windowSummary: string;
  left: number;
  right: number;
  cells: CellDatum[];
  buckets: BucketDatum[];
  valid: number;
  needSize: number;
  covered: boolean;
  answer: AnswerDatum;
  windowRange: string;
  windowLength: number;
  windowText: string;
  deficits: string[];
  /** L 下一步能不能移：只在窗口覆盖、准备收缩时给出 */
  leftDecision: LeftDecision | null;
}

function actionText(step: AlgorithmStep, index: number): string | undefined {
  switch (step.type) {
    case 'read':
      return `读取 s[${index}]`;
    case 'advance':
      return `R 移至 ${index + 1}`;
    case 'match':
      return `检查 ${step.currentChar} 是否达标`;
    case 'move-left':
      return `L 移出 s[${index}]`;
    case 'invalidate':
      return `${step.currentChar} 不足以覆盖`;
    case 'expand':
      return step.delta && step.delta.after > step.delta.required
        ? `s[${index}] 是多余副本`
        : `收进 s[${index}]`;
    case 'skip':
      return step.skipped && step.skipped.to > step.skipped.from
        ? `越过 s[${step.skipped.from}]–s[${step.skipped.to}]`
        : `跳过 s[${index}]`;
    case 'shrink':
      return `移出 s[${index}]`;
    case 'compare':
      return step.candidate ? `考察候选 [${step.candidate.start}, ${step.candidate.start + step.candidate.length})` : undefined;
    case 'found':
      return `记为最优`;
    default:
      return undefined;
  }
}

/** 把某一步的快照整理成画布要讲的五件事：字符行、需求桶、候选与最优、L 决策、覆盖结论。 */
export function buildViewModel(s: string, t: string, step: AlgorithmStep): ViewModel {
  const right = Math.min(step.right, s.length);
  const best =
    step.minStart >= 0 && step.minLen !== Infinity
      ? {
          start: step.minStart,
          length: step.minLen,
          text: s.substring(step.minStart, step.minStart + step.minLen),
        }
      : null;

  const buckets: BucketDatum[] = Array.from(step.need.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([char, required]) => {
      const count = step.window.get(char) ?? 0;
      const changed = step.delta?.char === char;
      return {
        char,
        required,
        count,
        matched: count >= required,
        changed,
        delta: changed ? step.delta!.after - step.delta!.before : 0,
        broke: changed && count < required,
      };
    });

  // 给窗口里的每个字符编号：同字符第 1..required 个是“需求名额”，之后的是冗余副本。
  const seen = new Map<string, number>();
  const cells: CellDatum[] = Array.from(s).map((char, index) => {
    const inWindow = index >= step.left && index < right;
    const inBest = !!best && index >= best.start && index < best.start + best.length;
    let ordinal = 0;
    let redundant = false;
    if (inWindow) {
      ordinal = (seen.get(char) ?? 0) + 1;
      seen.set(char, ordinal);
      const required = step.need.get(char);
      redundant = required !== undefined && ordinal > required;
    }
    const skippedNow = !!step.skipped && index >= step.skipped.from && index <= step.skipped.to;
    const state: CellState = inWindow
      ? 'window'
      : inBest
        ? 'best'
        : skippedNow
          ? 'skipped'
          : index < right
            ? 'scanned'
            : 'unread';
    return {
      index,
      char,
      state,
      focus: index === step.currentIndex,
      reading: step.type === 'read' && index === step.currentIndex,
      inWindow,
      inBest,
      irrelevant: inWindow && !step.need.has(char),
      ordinal,
      redundant,
      action: index === step.currentIndex ? actionText(step, index) : undefined,
    };
  });

  const candidate = step.candidate;
  const showCandidate = step.type === 'compare' || step.type === 'found';
  const verdict: AnswerDatum['verdict'] = !candidate || !showCandidate
    ? 'none'
    : step.isNewBest
      ? 'improve'
      : 'reject';

  const deficits = buckets.filter((b) => !b.matched).map((b) => `${b.char} 差 ${b.required - b.count}`);
  const covered = step.need.size > 0 && step.valid === step.need.size;

  let leftDecision: LeftDecision | null = null;
  const decisionIndex = step.type === 'move-left' ? step.currentIndex ?? step.left - 1 : step.left;
  if (decisionIndex >= 0 && decisionIndex < s.length && right > step.left && (step.type === 'compare' || step.type === 'found' || step.type === 'move-left' || step.type === 'shrink')) {
    const char = s[decisionIndex];
    const required = step.need.get(char);
    const count = step.window.get(char) ?? 0;
    if (required === undefined) {
      leftDecision = { kind: 'irrelevant', char, detail: `${char} 不在 t 中，移走它不影响覆盖` };
    } else if (count - 1 >= required) {
      leftDecision = { kind: 'removable', char, detail: `${char} 有 ${count} 个、需求 ${required}，移走一个仍达标` };
    } else {
      leftDecision = { kind: 'blocking', char, detail: `${char} 刚好 ${count}/${required} 个，移走就失去覆盖` };
    }
  }

  let windowSummary: string;
  if (step.type === 'complete') {
    windowSummary = step.result
      ? `扫描结束，最短覆盖子串是“${step.result}”（${step.minLen} 格）。`
      : `扫描结束仍未凑齐 t 的全部需求，因此没有覆盖子串。`;
  } else if (step.type === 'init') {
    windowSummary = `目标 t = “${t}”。先找齐每种字符的需求，valid 必须达到 ${step.need.size} 才能开始收缩。`;
  } else if (step.type === 'read' || step.type === 'skip') {
    const char = step.currentChar ?? '';
    windowSummary = step.need.has(char)
      ? `检查 s[${step.currentIndex}] = “${char}”：need 需要 ${step.need.get(char)} 个；窗口当前有 ${step.window.get(char) ?? 0} 个。`
      : `检查 s[${step.currentIndex}] = “${char}”：t 不需要它，读过后直接越过，不计入窗口频次。`;
  } else if (step.type === 'advance') {
    windowSummary = `R 已移动到 ${right}（下一格待读）；窗口范围是 [${step.left}, ${right})。`;
  } else if (step.type === 'expand' || step.type === 'match') {
    const char = step.delta?.char ?? step.currentChar ?? '';
    const count = step.window.get(char) ?? 0;
    const required = step.need.get(char) ?? 0;
    windowSummary = count >= required
      ? `“${char}”已满足 ${count}/${required} 个需求；达标字符 ${step.valid}/${step.need.size}。现在判断整个窗口是否已覆盖 t。`
      : `“${char}”还差 ${required - count} 个；已达标字符 ${step.valid}/${step.need.size}，继续移动 R 找缺少的字符。`;
  } else if (step.type === 'compare') {
    const bestText = step.previousBest ? `当前最短是“${s.slice(step.previousBest.start, step.previousBest.start + step.previousBest.length)}”（${step.previousBest.length} 格）` : '当前还没有答案';
    windowSummary = `${step.isNewBest ? '窗口已覆盖 t' : '窗口仍覆盖 t'}，候选“${step.candidate?.text ?? ''}”长 ${step.candidate?.length ?? 0} 格；${bestText}。`;
  } else if (step.type === 'found') {
    windowSummary = `答案更新为“${step.candidate?.text ?? ''}”（${step.candidate?.length ?? 0} 格）。继续移出左端，验证还能否更短。`;
  } else if (step.type === 'move-left') {
    const decision = leftDecision?.kind === 'removable'
      ? `移走后仍有足够的“${leftDecision.char}”，覆盖条件不会破坏。`
      : leftDecision?.kind === 'irrelevant'
        ? `“${leftDecision.char}”不属于需求，移走不会影响覆盖。`
        : `“${leftDecision?.char ?? step.currentChar}”是满足需求所需的字符，移走后会失去覆盖。`;
    windowSummary = `${decision} L 从 ${step.left - 1} 移到 ${step.left}，接下来更新需求桶。`;
  } else if (step.type === 'shrink') {
    const char = step.delta?.char ?? step.currentChar ?? '';
    const count = step.window.get(char) ?? 0;
    const required = step.need.get(char);
    windowSummary = required === undefined
      ? `“${char}”不在 t 中，已从左边移出；valid 仍是 ${step.valid}/${step.need.size}，可以继续收缩。`
      : count >= required
        ? `移出一个“${char}”后还剩 ${count}/${required}，需求仍满足；valid 不变，可以继续收缩。`
        : `移出一个“${char}”后只剩 ${count}/${required}；下一步把这类字符从 valid 中扣除。`;
  } else if (step.type === 'invalidate') {
    windowSummary = `“${step.currentChar}”少于需求，窗口失去覆盖；暂停收缩，重新扩张 R。`;
  } else {
    windowSummary = covered
      ? `当前窗口“${s.slice(step.left, right)}”覆盖了 t，继续比较候选并尝试收缩。`
      : `当前窗口“${s.slice(step.left, right)}”还未覆盖 t；${deficits.join('、') || '继续扫描字符'}。`;
  }

  const phase: TeachingPhase = step.type === 'init'
    ? '准备目标'
    : step.type === 'complete'
      ? '返回答案'
      : step.type === 'compare' || step.type === 'found'
        ? '检查并记录'
        : step.type === 'move-left' || step.type === 'shrink' || step.type === 'invalidate'
          ? '向左缩短'
          : covered
            ? '向左缩短'
            : '向右收集';

  return {
    s,
    t,
    step,
    phase,
    windowSummary,
    left: step.left,
    right,
    cells,
    buckets,
    valid: step.valid,
    needSize: step.need.size,
    covered,
    answer: {
      bestText: best?.text ?? '',
      bestRange: best ? `[${best.start}, ${best.start + best.length})` : '—',
      bestLength: best?.length ?? null,
      candidateText: candidate?.text ?? '',
      candidateRange: candidate ? `[${candidate.start}, ${candidate.start + candidate.length})` : '—',
      candidateLength: candidate?.length ?? null,
      verdict,
      previousLength: step.previousBest?.length ?? null,
    },
    windowRange: `[${step.left}, ${right})`,
    windowLength: right - step.left,
    windowText: s.substring(step.left, right),
    deficits,
    leftDecision,
  };
}
