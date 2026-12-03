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

  const deficits = buckets.filter((b) => !b.matched).map((b) => `“${b.char}”还差 ${b.required - b.count} 个`);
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
      ? `最终答案：“${step.result}” · ${step.minLen} 个字符`
      : '没有找到满足目标的子串';
  } else if (step.type === 'init') {
    windowSummary = `目标：${[...step.need.entries()].map(([char, count]) => `${char} × ${count}`).join(' · ')}  |  子串：空`;
  } else if (step.type === 'read') {
    const char = step.currentChar ?? '';
    const currentText = s.slice(step.left, right) || '空';
    windowSummary = step.need.has(char)
      ? `当前子串：“${currentText}”  |  “${char}”还需 ${Math.max(0, (step.need.get(char) ?? 0) - (step.window.get(char) ?? 0))} 个`
      : `当前子串：“${currentText}”  |  还缺 ${deficits.join('、') || '目标字符'}`;
  } else if (step.type === 'skip') {
    const currentText = s.slice(step.left, right) || '空';
    windowSummary = `当前子串：“${currentText}”  |  跳过不需要的字符 · 接下来：“${right < s.length ? s[right] : '扫描结束'}”`;
  } else if (step.type === 'advance') {
    windowSummary = `当前子串：“${s.slice(step.left, right)}”  |  “${step.currentChar ?? ''}”现有 ${step.delta?.before ?? 0} 个，加入后变 ${step.delta?.after ?? 0} 个`;
  } else if (step.type === 'expand' || step.type === 'match') {
    const char = step.delta?.char ?? step.currentChar ?? '';
    const count = step.window.get(char) ?? 0;
    const required = step.need.get(char) ?? 0;
    const currentText = s.slice(step.left, right) || '空';
    windowSummary = count >= required
      ? `当前子串：“${currentText}”  |  “${char}”已有 ${count}/${required} 个 · 已凑齐 ${step.valid}/${step.need.size} 类`
      : `当前子串：“${currentText}”  |  “${char}”还差 ${required - count} 个`;
  } else if (step.type === 'compare') {
    const bestText = step.previousBest ? `之前最短“${s.slice(step.previousBest.start, step.previousBest.start + step.previousBest.length)}”有 ${step.previousBest.length} 个字符` : '之前还没有答案';
    const candidateLength = step.candidate?.length ?? 0;
    windowSummary = step.isNewBest
      ? `正在比较：“${step.candidate?.text ?? ''}”  |  ${candidateLength} 个字符${step.previousBest ? `，比旧答案的 ${step.previousBest.length} 个更短` : ''} · 保存`
      : `正在比较：“${step.candidate?.text ?? ''}”  |  ${candidateLength} 个字符 · ${bestText} · 保留旧答案`;
  } else if (step.type === 'found') {
    windowSummary = `保存的最短答案：“${step.candidate?.text ?? ''}”（${step.candidate?.length ?? 0} 个字符）`;
  } else if (step.type === 'move-left') {
    const char = leftDecision?.char ?? step.currentChar ?? '';
    const remaining = step.need.has(char) ? (step.window.get(char) ?? 0) - 1 : null;
    const required = step.need.get(char);
    const result = required === undefined ? '移除不会影响目标' : remaining! < required ? '移除后会缺少目标字符' : '移除后仍满足目标';
    windowSummary = `准备移除“${char}”  |  移除后还剩 ${remaining ?? 0} 个 · ${result}`;
  } else if (step.type === 'shrink') {
    const char = step.delta?.char ?? step.currentChar ?? '';
    const count = step.window.get(char) ?? 0;
    const required = step.need.get(char);
    windowSummary = required === undefined
      ? `移除了不需要的字符“${char}” · 目标数量不变，可以继续缩短`
      : count >= required
        ? `“${char}”移出后还有 ${count} 个（需要 ${required} 个）· 仍可缩短`
        : `“${char}”移出后只剩 ${count} 个（需要 ${required} 个）· 不再满足目标`;
  } else if (step.type === 'invalidate') {
    windowSummary = `刚移除“${step.currentChar}”，目标数量不够 · 停止缩短，重新收集`;
  } else {
    windowSummary = covered
      ? `当前子串：“${s.slice(step.left, right)}”  |  已找到全部目标字符，可以试着缩短`
      : `当前子串：“${s.slice(step.left, right)}”  |  还缺 ${deficits.join('、') || '目标字符'}`;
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
