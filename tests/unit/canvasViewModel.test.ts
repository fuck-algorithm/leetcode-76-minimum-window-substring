import { describe, expect, it } from 'vitest';
import { generateMinWindowSteps } from '../../src/algorithm/minWindowSteps';
import { buildViewModel } from '../../src/components/Canvas/viewModel';
import { boundaryX, cellCenterX, computeLayout, estimateTextWidth } from '../../src/components/Canvas/layout';

const S = 'AAABC';
const T = 'AABC';

const makeModel = (stepType: string) => {
  const steps = generateMinWindowSteps(S, T);
  const step = steps.find((st) => st.type === stepType) ?? steps[0];
  return buildViewModel(S, T, step);
};

describe('buildViewModel', () => {
  it('把每一步归入清晰的算法阶段', () => {
    const steps = generateMinWindowSteps('AXAB', 'AB');
    const phase = (type: string) => buildViewModel('AXAB', 'AB', steps.find((item) => item.type === type)!).phase;
    expect(phase('init')).toBe('准备目标');
    expect(phase('read')).toBe('向右收集');
    expect(phase('compare')).toBe('检查并记录');
    expect(phase('found')).toBe('检查并记录');
    expect(phase('move-left')).toBe('向左缩短');
    expect(phase('complete')).toBe('返回答案');
  });

  it('每类步骤都补充“现在发生什么/接下来做什么”的窗口摘要', () => {
    const steps = generateMinWindowSteps('AXAB', 'AB');
    const summary = (type: string) => {
      const step = steps.find((item) => item.type === type)!;
      return buildViewModel('AXAB', 'AB', step).windowSummary;
    };
    expect(summary('read')).toContain('正在组成的子串');
    expect(summary('skip')).toContain('跳过后子串');
    expect(summary('compare')).toContain('个字符');
    expect(summary('move-left')).toContain('移除');
    expect(summary('invalidate')).toContain('目标字符不够');
    expect(summary('complete')).toContain('最终答案');
  });

  it('需求桶按字符排序，并给出窗口计数与达标标记', () => {
    const model = makeModel('expand');
    expect(model.buckets.map((b) => b.char)).toEqual(['A', 'B', 'C']);
    const a = model.buckets.find((b) => b.char === 'A')!;
    expect(a.required).toBe(2);
    expect(a.count).toBeGreaterThanOrEqual(0);
    expect(a.matched).toBe(a.count >= a.required);
  });

  it('读取帧将当前字符标为 reading，并在动作气泡中标明索引', () => {
    const steps = generateMinWindowSteps('AX', 'A');
    const read = steps.find((st) => st.type === 'read')!;
    const model = buildViewModel('AX', 'A', read);
    expect(model.cells[0].reading).toBe(true);
    expect(model.cells[0].action).toBe('读取 s[0]');
    expect(model.cells[0].inWindow).toBe(false);
    expect(model.right).toBe(0);
  });

  it('窗口内同字符的序号逐个递增，超出需求的副本标记为冗余', () => {
    const steps = generateMinWindowSteps(S, T);
    // 找到窗口里已经有 3 个 A 的时刻（t 只需要 2 个）
    const step = steps.find((st) => (st.window.get('A') ?? 0) === 3)!;
    const model = buildViewModel(S, T, step);
    const windowAs = model.cells.filter((c) => c.inWindow && c.char === 'A');
    expect(windowAs.length).toBe(3);
    expect(windowAs.map((c) => c.ordinal)).toEqual([1, 2, 3]);
    expect(windowAs.map((c) => c.redundant)).toEqual([false, false, true]);
  });

  it('字符格状态遵循“窗口 > 历史最优 > 已扫描 > 未读”的优先级', () => {
    const model = makeModel('found');
    for (const cell of model.cells) {
      if (cell.inWindow) expect(cell.state).toBe('window');
      else if (cell.inBest) expect(cell.state).toBe('best');
      else if (cell.index < model.right) expect(cell.state).toBe('scanned');
      else expect(cell.state).toBe('unread');
    }
  });

  it('覆盖时给出 valid = need.size，并标记 covered', () => {
    const model = makeModel('compare');
    expect(model.needSize).toBe(3);
    expect(model.valid).toBe(3);
    expect(model.covered).toBe(true);
    expect(model.deficits).toEqual([]);
  });

  it('未覆盖时 deficits 会列出每个还差的字符', () => {
    const model = makeModel('init');
    expect(model.covered).toBe(false);
    expect(model.deficits.length).toBe(3);
  });

  it('L 决策告诉观众“能不能移走左端字符”', () => {
    const steps = generateMinWindowSteps(S, T);

    const removable = steps.find((st) => {
      if (st.type !== 'compare') return false;
      const m = buildViewModel(S, T, st);
      return m.leftDecision?.kind === 'removable';
    });
    expect(removable).toBeTruthy();
    expect(buildViewModel(S, T, removable!).leftDecision!.detail.length).toBeGreaterThan(6);

    const blocking = steps.find((st) => {
      const m = buildViewModel(S, T, st);
      return m.leftDecision?.kind === 'blocking';
    });
    expect(blocking).toBeTruthy();
  });

  it('候选不更短时 verdict 为 reject，并带上历史最优长度', () => {
    const s = 'ADOBECODEBANC';
    const t = 'ABC';
    const steps = generateMinWindowSteps(s, t);
    const rejectStep = steps.find((st) => st.type === 'compare' && st.isNewBest === false && st.previousBest);
    expect(rejectStep).toBeTruthy();
    const model = buildViewModel(s, t, rejectStep!);
    expect(model.answer.verdict).toBe('reject');
    expect(model.answer.previousLength).toBe(rejectStep!.previousBest!.length);
    expect(model.answer.candidateLength).toBeGreaterThanOrEqual(rejectStep!.previousBest!.length);
  });

  it('candidate / best 的区间字符串可直接用于标签', () => {
    const model = makeModel('found');
    expect(model.answer.bestRange).toMatch(/^\[\d+, \d+\)$/);
    expect(model.answer.candidateRange).toMatch(/^\[(\d+, \d+\)|—)$/);
  });
});

describe('computeLayout', () => {
  it('布局只依赖容器尺寸与输入规模，同输入下稳定', () => {
    const a = computeLayout(1064, 643, 5, 3);
    const b = computeLayout(1064, 643, 5, 3);
    expect(a).toEqual(b);
  });

  it('窄容器走紧凑布局，宽容器走常规布局', () => {
    expect(computeLayout(400, 300, 5, 3).compact).toBe(true);
    expect(computeLayout(1064, 643, 5, 3).compact).toBe(false);
  });

  it('需求桶数量与 need 种类数一致，且互不重叠', () => {
    const layout = computeLayout(1064, 643, 5, 3);
    expect(layout.bucketRects.length).toBe(3);
    for (let i = 0; i < layout.bucketRects.length; i++) {
      for (let j = i + 1; j < layout.bucketRects.length; j++) {
        const a = layout.bucketRects[i];
        const b = layout.bucketRects[j];
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap).toBe(false);
      }
    }
  });

  it('需求桶与答案卡不重叠', () => {
    const layout = computeLayout(1064, 643, 5, 3);
    const bucket = layout.bucketRects[0];
    const card = layout.bestCard;
    const overlap = bucket.x < card.x + card.w && card.x < bucket.x + bucket.w
      && bucket.y < card.y + card.h && card.y < bucket.y + bucket.h;
    expect(overlap).toBe(false);
  });

  it('字符行、指针行、信息带按上下顺序排布，互不穿插', () => {
    const layout = computeLayout(1064, 643, 5, 3);
    expect(layout.stringY).toBeLessThan(layout.indexY);
    expect(layout.indexY).toBeLessThan(layout.ptrY);
    expect(layout.ptrY + layout.pillH).toBeLessThan(layout.bucketTitleY);
    expect(layout.bucketRects[0].y).toBeGreaterThan(layout.bucketTitleY);
    expect(layout.footerY).toBeGreaterThan(layout.candCard.y + layout.candCard.h);
  });

  it('单元格中心与左闭右开边界坐标正确', () => {
    const layout = computeLayout(1064, 643, 5, 3);
    expect(cellCenterX(layout, 0)).toBeCloseTo(layout.stringX + layout.pitch / 2, 5);
    expect(boundaryX(layout, 0, 5)).toBeCloseTo(layout.stringX, 5);
    expect(boundaryX(layout, 5, 5)).toBeCloseTo(layout.stringX + 5 * layout.pitch, 5);
  });

  it('estimateTextWidth 把中文按整字号、英文按半字号估算', () => {
    expect(estimateTextWidth('ab', 10)).toBeCloseTo(11.2, 5);
    expect(estimateTextWidth('窗口', 10)).toBeCloseTo(20, 5);
  });
});
