import * as d3 from 'd3';
import { AlgorithmStep } from '../../algorithm/minWindowSteps';
import { BucketDatum, CellDatum, ViewModel } from './viewModel';
import { boundaryX, cellCenterX, clamp, estimateW, Layout } from './layout';

export const COLORS = {
  window: { fill: '#f59e0b', stroke: '#d97706', text: '#111827' },
  best: { fill: '#0f766e', stroke: '#14b8a6', text: '#ecfdf5' },
  scanned: { fill: '#334155', stroke: '#475569', text: '#cbd5e1' },
  skipped: { fill: '#2b3a4d', stroke: '#64748b', text: '#94a3b8' },
  unread: { fill: '#1e293b', stroke: '#334155', text: '#94a3b8' },
  accent: '#fbbf24',
  ok: '#34d399',
  bad: '#f87171',
  muted: '#94a3b8',
  title: '#e2e8f0',
};

/** 相邻步骤之间的过渡时长；跳步时由调用方置 0。 */
export type Timing = { duration: number };

function isReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function resolveTiming(): Timing {
  return { duration: isReducedMotion() ? 0 : 320 };
}

/** 退场统一用淡出后 remove，避免与其它命名过渡冲突导致残留透明元素。 */
function fadeOutAndRemove(selection: d3.Selection<SVGElement, unknown, null, undefined>, timing: Timing) {
  selection
    .interrupt('exit')
    .transition('exit')
    .duration(timing.duration)
    .attr('opacity', 0)
    .on('end', function () {
      d3.select(this).remove();
    });
}

function ensureLayers(root: d3.Selection<SVGGElement, unknown, null, undefined>) {
  const layers: Record<string, d3.Selection<SVGGElement, unknown, null, undefined>> = {};
  for (const name of ['background', 'bracket', 'cells', 'pointer', 'buckets', 'answer', 'labels']) {
    let layer = root.select<SVGGElement>(`g.layer-${name}`);
    if (layer.empty()) {
      layer = root.append('g').attr('class', `layer-${name}`).attr('data-layer', name);
    }
    layers[name] = layer;
  }
  return layers;
}

/** 窗口底衬：覆盖 [left, right)，随 L/R 平移。 */
function renderWindowBand(layers: ReturnType<typeof ensureLayers>, model: ViewModel, layout: Layout, timing: Timing) {
  const hasWindow = model.right > model.left;
  const x = boundaryX(layout, model.left, model.cells.length);
  const w = Math.max(0, (model.right - model.left) * layout.pitch);
  const band = layers.background.selectAll<SVGRectElement, boolean>('rect.window-band')
    .data(hasWindow ? [true] : []);

  // enter 只能消费一次：先 append 出真实节点，再与 update 合并，否则第二次 enter() 拿到的是占位节点。
  const enter = band.enter()
    .append('rect')
    .attr('class', 'window-band')
    .attr('rx', 10)
    .attr('fill', 'rgba(245, 158, 11, 0.12)')
    .attr('stroke', '#f59e0b')
    .attr('stroke-width', 1.5)
    .attr('stroke-dasharray', '6 3')
    .attr('x', x)
    .attr('y', layout.stringY - 8)
    .attr('height', layout.cellH + 16)
    .attr('width', w)
    .attr('opacity', 0);

  const merged = enter.merge(band);
  merged.interrupt('band')
    .transition('band')
    .duration(timing.duration)
    .ease(d3.easeCubicOut)
    .attr('opacity', 1)
    .attr('x', x)
    .attr('y', layout.stringY - 8)
    .attr('width', w)
    .attr('height', layout.cellH + 16);

  band.exit().call((sel) => fadeOutAndRemove(sel as unknown as d3.Selection<SVGElement, unknown, null, undefined>, timing));
}

/** 上方括号：候选窗口（黄）与历史最优（青），位置由 start/length 决定，不重叠。 */
function renderBrackets(layers: ReturnType<typeof ensureLayers>, model: ViewModel, layout: Layout, timing: Timing) {
  const marks: Array<{ id: string; start: number; length: number; color: string; label: string; show: boolean }> = [
    {
      id: 'best',
      start: model.answer.bestLength === null ? 0 : Number(model.answer.bestRange.match(/\[(\d+)/)?.[1] ?? 0),
      length: model.answer.bestLength ?? 0,
      color: '#2dd4bf',
      label: model.answer.bestLength === null ? '历史最优：还没有' : `历史最优 ${model.answer.bestText}（长 ${model.answer.bestLength}）`,
      show: true,
    },
    {
      id: 'candidate',
      start: Number(model.answer.candidateRange.match(/\[(\d+)/)?.[1] ?? 0),
      length: model.answer.candidateLength ?? 0,
      color: '#fde68a',
      label: model.answer.candidateLength === null ? '' : `候选窗口（长 ${model.answer.candidateLength}）`,
      show: model.answer.verdict !== 'none',
    },
  ];

  const visible = marks.filter((m) => m.show && m.length > 0);
  const groups = layers.bracket.selectAll<SVGGElement, (typeof marks)[number]>('g.bracket')
    .data(visible, (d) => d.id);

  const enter = groups.enter().append('g').attr('class', 'bracket').attr('data-bracket', (d) => d.id).attr('opacity', 0);
  enter.append('path').attr('class', 'bracket-path').attr('fill', 'none').attr('stroke-width', 2);
  enter.append('text').attr('class', 'bracket-label').attr('font-weight', '700');

  const merged = enter.merge(groups as never);

  merged.interrupt('bracket')
    .transition('bracket')
    .duration(timing.duration)
    .attr('opacity', 1);

  merged.select<SVGPathElement>('.bracket-path')
    .attr('stroke', (d) => d.color)
    .attr('d', (d) => {
      const x1 = boundaryX(layout, d.start, model.cells.length) + 1;
      const x2 = boundaryX(layout, d.start + d.length, model.cells.length) - 1;
      // 历史最优在外层、候选窗口在内层，两层高度错开，避免长区间时互相压字
      const y = d.id === 'best' ? layout.bestBracketY : layout.candBracketY;
      const arm = 8;
      return `M${x1},${y + arm} L${x1},${y} L${x2},${y} L${x2},${y + arm}`;
    });

  merged.select<SVGTextElement>('.bracket-label')
    .attr('fill', (d) => d.color)
    .attr('font-size', `${layout.labelFont}px`)
    .attr('text-anchor', 'middle')
    .attr('x', (d) => {
      const mid = (boundaryX(layout, d.start, model.cells.length) + boundaryX(layout, d.start + d.length, model.cells.length)) / 2;
      return Math.max(40, Math.min(layout.width - 40, mid));
    })
    .attr('y', (d) => (d.id === 'best' ? layout.bestLabelY : layout.candLabelY))
    .attr('opacity', (d) => (d.label ? 1 : 0))
    .text((d) => d.label);

  // 候选窗口与历史最优完全相同时（刚记录的 found 步），只显示一层，避免两条线重叠。
  const identical = model.answer.verdict === 'improve'
    && model.answer.bestLength !== null
    && model.answer.candidateLength === model.answer.bestLength
    && model.answer.candidateRange === model.answer.bestRange;
  merged.select<SVGPathElement>('.bracket-path').attr('opacity', (d) => (d.id === 'candidate' && identical ? 0 : 1));
  merged.select<SVGTextElement>('.bracket-label').attr('opacity', (d) => (d.id === 'candidate' && identical ? 0 : 1));

  groups.exit().call((sel) => fadeOutAndRemove(sel as never, timing));

  // 历史最优下划条：即使当前窗口盖住了它，也能在字符行下方看到过去的最好答案在哪一段。
  const strips = layers.bracket.selectAll<SVGRectElement, { start: number; length: number }>('rect.best-strip')
    .data(model.answer.bestLength === null ? [] : [{ start: Number(model.answer.bestRange.match(/\[(\d+)/)?.[1] ?? 0), length: model.answer.bestLength }]);
  const stripEnter = strips.enter()
    .append('rect')
    .attr('class', 'best-strip')
    .attr('rx', 2)
    .attr('height', 3)
    .attr('fill', '#2dd4bf');
  stripEnter
    .merge(strips)
    .attr('x', (d) => boundaryX(layout, d.start, model.cells.length) + 2)
    .attr('width', (d) => Math.max(6, d.length * layout.pitch - 4))
    .attr('y', layout.bestStripY);
  strips.exit().remove();

}

/** 字符行：每格一个稳定 key（索引），只切状态类名与文字，不重建。 */
function renderCells(layers: ReturnType<typeof ensureLayers>, model: ViewModel, layout: Layout, timing: Timing) {
  const groups = layers.cells.selectAll<SVGGElement, CellDatum>('g.char-cell')
    .data(model.cells, (d) => d.index);

  const enter = groups.enter()
    .append('g')
    .attr('class', 'char-cell')
    .attr('data-index', (d) => d.index)
    .attr('transform', (d) => `translate(${cellCenterX(layout, d.index)}, ${layout.stringY + layout.cellH / 2})`)
    .attr('opacity', 0);

  enter.append('rect').attr('class', 'cell-rect').attr('rx', 6);
  enter.append('text').attr('class', 'cell-char').attr('text-anchor', 'middle').attr('font-weight', '700');
  enter.append('text').attr('class', 'cell-ordinal').attr('text-anchor', 'end').attr('font-weight', '700');

  const merged = enter.merge(groups as never)
    .attr('data-state', (d) => d.state)
    .attr('data-focus', (d) => (d.focus ? 'true' : 'false'))
    .attr('data-reading', (d) => (d.reading ? 'true' : 'false'))
    .attr('data-window', (d) => (d.inWindow ? 'true' : 'false'));

  merged.interrupt('cell')
    .transition('cell')
    .duration(timing.duration)
    .ease(d3.easeCubicOut)
    .attr('opacity', 1)
    .attr('transform', (d) => `translate(${cellCenterX(layout, d.index)}, ${layout.stringY + layout.cellH / 2})`);

  merged.select<SVGRectElement>('.cell-rect')
    .attr('width', layout.cellW)
    .attr('height', layout.cellH)
    .attr('x', -layout.cellW / 2)
    .attr('y', -layout.cellH / 2)
    .attr('fill', (d) => (d.reading ? '#0e7490' : COLORS[d.state].fill))
    .attr('stroke', (d) => (d.focus ? '#f8fafc' : COLORS[d.state].stroke))
    .attr('stroke-width', (d) => (d.focus ? 2.5 : 1.5))
    .attr('opacity', (d) => (d.redundant ? 0.72 : 1))
    .attr('stroke-dasharray', (d) => (d.redundant || d.state === 'skipped' ? '4 3' : null));

  merged.select<SVGTextElement>('.cell-char')
    .attr('y', layout.charFont * 0.36)
    .attr('fill', (d) => (d.reading ? '#ecfeff' : COLORS[d.state].text))
    .attr('font-size', `${layout.charFont}px`)
    .text((d) => d.char);

  // 窗口内需求名额编号：第 1..n 个标 1..n，超出需求的标“+”提示冗余。
  merged.select<SVGTextElement>('.cell-ordinal')
    .attr('x', layout.cellW / 2 - 3)
    .attr('y', -layout.cellH / 2 + Math.max(8, layout.indexFont + 2))
    .attr('fill', (d) => (d.redundant ? '#94a3b8' : '#78350f'))
    .attr('font-size', `${Math.max(6, layout.indexFont - 1)}px`)
    .attr('opacity', (d) => (d.inWindow ? (d.redundant ? 0.85 : 1) : 0))
    .text((d) => (d.redundant ? '冗余' : String(d.ordinal)));

  groups.exit().call((sel) => fadeOutAndRemove(sel as never, timing));

  // 索引行：与格子同样按索引 join，只有格距变化时才平移。
  const indexLabels = layers.cells.selectAll<SVGTextElement, CellDatum>('text.index-label')
    .data(model.cells, (d) => d.index);
  indexLabels.enter()
    .append('text')
    .attr('class', 'index-label')
    .attr('text-anchor', 'middle')
    .merge(indexLabels)
    .attr('x', (d) => cellCenterX(layout, d.index))
    .attr('y', layout.indexY)
    .attr('fill', '#64748b')
    .attr('font-size', `${layout.indexFont}px`)
    .text((d) => d.index);

  indexLabels.exit().remove();
}

/** L / R：贴着窗口边界的缝隙，说明“含 / 不含”，并把 L 能不能移写清楚。 */
function renderPointers(layers: ReturnType<typeof ensureLayers>, model: ViewModel, layout: Layout, timing: Timing) {
  const leftX = boundaryX(layout, model.left, model.cells.length);
  const rightX = boundaryX(layout, model.right, model.cells.length);
  const pillY = layout.ptrY;

  const items = [
    {
      id: 'left',
      x: Math.max(14, Math.min(layout.width - 14, leftX)),
      fill: COLORS.window.fill,
      textFill: '#111827',
      label: compositePointerText('左边界', '起点（包含）', model.leftDecision, layout, true),
      data: model.step.left.toString(),
    },
    {
      id: 'right',
      x: Math.max(14, Math.min(layout.width - 14, rightX)),
      fill: COLORS.best.stroke,
      textFill: '#ecfdf5',
      label: compositePointerText('右边界', '下一个要看（不包含）', null, layout, false),
      data: model.right.toString(),
    },
  ];

  const groups = layers.pointer.selectAll<SVGGElement, (typeof items)[number]>('g.pointer-pill')
    .data(items, (d) => d.id);

  const enter = groups.enter()
    .append('g')
    .attr('class', 'pointer-pill')
    .attr('data-pointer', (d) => d.id)
    .attr('transform', (d) => `translate(${d.x}, ${pillY})`)
    .attr('opacity', 0);
  enter.append('rect').attr('class', 'pill-bg').attr('rx', (layout.pillH) / 2).attr('height', layout.pillH).attr('y', 0);
  enter.append('text').attr('class', 'pill-text').attr('dominant-baseline', 'middle');

  const merged = enter.merge(groups as never)
    .attr('data-index', (d) => d.data);

  merged.interrupt('pill')
    .transition('pill')
    .duration(timing.duration)
    .ease(d3.easeCubicOut)
    .attr('opacity', 1)
    .attr('transform', (d) => `translate(${d.x}, ${pillY})`);

  merged.select<SVGRectElement>('.pill-bg')
    .attr('fill', (d) => d.fill)
    .attr('width', (d) => estimatePillWidth(d.label, layout.pillFont) + 12)
    .attr('x', (d) => -(estimatePillWidth(d.label, layout.pillFont) + 12) / 2);

  merged.select<SVGTextElement>('.pill-text')
    .attr('y', layout.pillH / 2 + 1)
    .attr('text-anchor', 'middle')
    .attr('fill', (d) => d.textFill)
    .attr('font-size', `${layout.pillFont}px`)
    .attr('font-weight', '700')
    .text((d) => d.label);

  groups.exit().call((sel) => fadeOutAndRemove(sel as never, timing));

  // R 的“不含”边界竖线：画在 right 位置的格缝上，强化左闭右开。
  const dashed = layers.pointer.selectAll<SVGLineElement, number>('line.right-cut')
    .data([model.right]);
  dashed.enter()
    .append('line')
    .attr('class', 'right-cut')
    .merge(dashed)
    .attr('x1', (d) => boundaryX(layout, d, model.cells.length))
    .attr('x2', (d) => boundaryX(layout, d, model.cells.length))
    .attr('y1', layout.stringY - 4)
    .attr('y2', layout.stringY + layout.cellH + 4)
    .attr('stroke', '#14b8a6')
    .attr('stroke-width', 2)
    .attr('stroke-dasharray', '3 3');
}

function estimatePillWidth(text: string, fontSize: number): number {
  let w = 0;
  for (const ch of text) w += /[　-鿿＀-￯]/.test(ch) ? fontSize : fontSize * 0.56;
  return w;
}

function compositePointerText(
  tag: string,
  suffix: string,
  decision: ViewModel['leftDecision'],
  layout: Layout,
  isLeft: boolean,
): string {
  const base = isLeft ? `${tag}（L）${suffix}` : `${tag}（R）${suffix}`;
  if (!isLeft) return layout.compact ? tag : base;
  if (!decision || layout.compact) return base;
  const mark = { removable: '✓ 可移', blocking: '✕ 移走即失效', irrelevant: '✓ 无关可移' }[decision.kind];
  return `${base} · ${mark}`;
}

/**
 * 需求桶：每个 t 中的字符占一行 —— 左边是字符，中间是按需求个数排的槽位，
 * 右边是“窗口 n / 需要 m”。槽位填满 = 这类字符达标；多收的副本点亮琥珀色额外格。
 */
function renderBuckets(layers: ReturnType<typeof ensureLayers>, model: ViewModel, layout: Layout, timing: Timing) {
  const title = layers.buckets.selectAll<SVGTextElement, string>('text.bucket-title')
    .data([model.needSize && !layout.compact ? '目标字符清单 · 每一格代表要找到的一个字符，整行填满才算够' : '']);
  title.enter().append('text').attr('class', 'bucket-title');
  title
    .merge(title as never)
    .attr('x', 24)
    .attr('y', layout.bucketTitleY)
    .attr('fill', COLORS.muted)
    .attr('font-size', `${layout.labelFont}px`)
    .attr('font-weight', '600')
    .attr('opacity', (d) => (d ? 1 : 0))
    .text((d) => d);

  // valid 计数：每个字符一个点，按需求桶顺序排列，哪个字符达标哪个点就亮
  const validDots = layers.buckets.selectAll<SVGCircleElement, BucketDatum>('circle.valid-dot')
    .data(model.buckets, (d) => d.char);
  const dotR = layout.compact ? 3 : 4;
  const dotPitch = layout.compact ? 8 : 11;
  // 紧凑模式下点放在需求药丸上方居中，不与药丸、指针抢位置
  const dotsTotal = model.needSize * dotPitch;
  const dotsX0 = layout.compact
    ? layout.width / 2 - (dotsTotal + 8 + estimateW(`valid ${model.valid}/${model.needSize}`, layout.labelFont)) / 2
    : 24 + estimateW('目标字符清单 · 每一格代表要找到的一个字符，整行填满才算够', layout.labelFont) + 16;
  const validDotEnter = validDots.enter()
    .append('circle')
    .attr('class', 'valid-dot');
  validDotEnter
    .merge(validDots)
    .attr('display', layout.compact ? 'none' : null)
    .attr('r', dotR)
    .attr('cy', layout.validY - (layout.compact ? 0 : 4))
    .attr('cx', (_, i) => dotsX0 + i * dotPitch)
    .attr('fill', (d) => (d.matched ? COLORS.ok : 'rgba(148,163,184,0.28)'))
    .attr('stroke', (d) => (d.matched ? 'none' : '#475569'))
    .attr('stroke-width', 1)
    .attr('data-matched', (d) => (d.matched ? 'true' : 'false'));

  const validText = layers.buckets.selectAll<SVGTextElement, string>('text.valid-text')
    .data([`${model.valid}/${model.needSize} 类字符已满足目标`]);
  validText.enter().append('text').attr('class', 'valid-text').attr('font-weight', '700');
  validText
    .merge(validText as never)
    .attr('display', layout.compact ? 'none' : null)
    .attr('x', dotsX0 + dotsTotal + 6)
    .attr('y', layout.validY)
    .attr('text-anchor', 'start')
    .attr('fill', model.covered ? COLORS.ok : COLORS.muted)
    .attr('font-size', `${layout.labelFont}px`)
    .text((d) => d);

  const groups = layers.buckets.selectAll<SVGGElement, BucketDatum>('g.bucket')
    .data(model.buckets, (d) => d.char);
  const rectOf = (i: number) => layout.bucketRects[i] ?? layout.bucketRects[0];

  const enter = groups.enter()
    .append('g')
    .attr('class', 'bucket')
    .attr('data-char', (d) => d.char)
    .attr('transform', (_, i) => {
      const rect = rectOf(i);
      return `translate(${rect?.x ?? 0}, ${rect?.y ?? 0})`;
    })
    .attr('opacity', 0);
  enter.append('rect').attr('class', 'bucket-bg').attr('rx', 8);
  enter.append('rect').attr('class', 'bucket-progress');
  enter.append('text').attr('class', 'bucket-char').attr('font-weight', '700');
  enter.append('text').attr('class', 'bucket-count').attr('font-weight', '600').attr('text-anchor', 'end');
  enter.append('g').attr('class', 'bucket-slots');

  const merged = enter.merge(groups as never)
    .attr('data-matched', (d) => (d.matched ? 'true' : 'false'))
    .attr('data-changed', (d) => (d.changed ? 'true' : 'false'))
    .attr('data-broke', (d) => (d.broke ? 'true' : 'false'));

  merged.interrupt('bucket')
    .transition('bucket')
    .duration(timing.duration)
    .ease(d3.easeCubicOut)
    .attr('opacity', 1)
    .attr('transform', (_, i) => {
      const rect = rectOf(i);
      return `translate(${rect?.x ?? 0}, ${rect?.y ?? 0})`;
    });

  merged.select<SVGRectElement>('.bucket-bg')
    .attr('width', (_, i) => rectOf(i)?.w ?? 0)
    .attr('height', (_, i) => rectOf(i)?.h ?? 0)
    .attr('fill', (d) => (d.matched ? 'rgba(45, 212, 191, 0.16)' : '#1e293b'))
    .attr('stroke', (d) => {
      if (d.broke) return COLORS.bad;
      if (d.changed) return d.matched ? COLORS.ok : COLORS.accent;
      return d.matched ? '#2dd4bf' : '#64748b';
    })
    .attr('stroke-width', (d) => (d.changed ? 2.5 : 1.2));

  // 行底进度条：窗口计数占需求的比例，比只看数字更快读懂“还差多少”
  merged.select<SVGRectElement>('.bucket-progress')
    .attr('x', 0)
    .attr('y', (_, i) => (rectOf(i)?.h ?? 0) - 5)
    .attr('width', (d, i) => {
      const rect = rectOf(i);
      if (!rect) return 0;
      const ratio = Math.min(1, d.count / Math.max(1, d.required));
      return rect.w * ratio;
    })
    .attr('height', 4)
    .attr('rx', 2)
    .attr('fill', (d) => (d.matched ? '#2dd4bf' : d.count > 0 ? COLORS.accent : 'transparent'));

  const rowMode = !layout.bucketChipMode;
  merged.select<SVGTextElement>('.bucket-char')
    .attr('x', 12)
    .attr('y', (_, i) => {
      const rect = rectOf(i);
      if (!rect) return 0;
      return layout.bucketChipMode ? rect.h / 2 + 4 : rect.h / 2 + layout.bucketCharFont * 0.38;
    })
    .attr('fill', (d) => (d.matched ? '#5eead4' : COLORS.accent))
    .attr('font-size', `${layout.bucketChipMode ? 12 : layout.bucketCharFont}px`)
    .text((d) => d.char);

  merged.select<SVGTextElement>('.bucket-count')
    .attr('x', (_, i) => (rectOf(i)?.w ?? 0) - (layout.bucketChipMode ? -8 : 10))
    .attr('y', (_, i) => {
      const rect = rectOf(i);
      if (!rect) return 0;
      return layout.bucketChipMode ? rect.h / 2 + 4 : rect.h / 2 + layout.bucketMetaFont * 0.38;
    })
    .attr('fill', (d) => (d.broke ? COLORS.bad : d.matched ? COLORS.ok : COLORS.muted))
    .attr('font-size', `${layout.bucketMetaFont}px`)
    .text((d) => `${d.count}/${d.required}${rowMode ? (d.matched ? ' 达标' : ` 差 ${d.required - d.count}`) : ''}`);

  // 紧凑模式只用药丸文字表达进度，不再画槽位组
  if (layout.bucketChipMode) {
    merged.select('.bucket-slots').selectAll('*').remove();
    merged.select<SVGTextElement>('.bucket-char')
      .attr('x', (_, i) => (rectOf(i)?.w ?? 0) / 2)
      .attr('y', (_, i) => (rectOf(i)?.h ?? 0) / 2 + layout.bucketCharFont * 0.36)
      .attr('text-anchor', 'middle')
      .text((d) => `${d.char}${d.matched ? '✓' : '✕'} ${d.count}/${d.required}`);
    merged.select<SVGTextElement>('.bucket-count').text('');
    merged.select<SVGRectElement>('.bucket-progress')
      .attr('y', (_, i) => (rectOf(i)?.h ?? 0) - 3)
      .attr('height', 3);
    return;
  }
  merged.select<SVGTextElement>('.bucket-char').attr('text-anchor', 'start');
  merged.each(function (d, i) {
    const rect = rectOf(i);
    const slotGroup = d3.select(this).select<SVGGElement>('.bucket-slots');
    if (!rect || layout.bucketChipMode) {
      slotGroup.selectAll('*').remove();
      return;
    }
    const charLabelW = layout.bucketCharFont + 22;
    const countW = layout.bucketMetaFont * 8 + 16;
    const availableW = Math.max(12, rect.w - charLabelW - countW);
    const gap = 5;
    const slot = clamp(Math.floor((availableW - (d.required - 1) * gap) / d.required), 7, Math.min(22, rect.h - 18));
    const startX = charLabelW + Math.max(0, (availableW - (d.required * slot + (d.required - 1) * gap)) / 2);
    const slotY = rect.h / 2 - slot / 2;

    const slots = slotGroup.selectAll<SVGRectElement, number>('rect.bucket-slot')
      .data(d3.range(d.required) as number[], (k) => k);
    const slotEnter = slots.enter()
      .append('rect')
      .attr('class', 'bucket-slot')
      .attr('rx', 3)
      .attr('opacity', 1);
    slotEnter.merge(slots)
      .attr('x', (k) => startX + k * (slot + gap))
      .attr('y', slotY)
      .attr('height', slot)
      .attr('width', slot)
      .attr('fill', (k) => (k < d.count ? COLORS.ok : 'rgba(148,163,184,0.12)'))
      .attr('stroke', (k) => (k < d.count ? 'none' : '#475569'))
      .attr('stroke-dasharray', (k) => (k < d.count ? null : '2 2'));
    slots.exit().remove();

    // 达标后多收的副本：在槽位后面追加琥珀色“+”，说明它不占名额但仍是冗余
    const extra = slotGroup.selectAll<SVGTextElement, number>('text.bucket-extra')
      .data(d.count > d.required ? [d.count - d.required] : []);
    extra.enter().append('text').attr('class', 'bucket-extra').attr('font-weight', '700');
    const totalSlotsW = d.required * slot + (d.required - 1) * gap;
    extra
      .merge(extra as never)
      .attr('x', () => startX + totalSlotsW + 5)
      .attr('y', () => slotY + slot / 2 + 4)
      .attr('fill', COLORS.accent)
      .attr('font-size', `${Math.max(8, Math.min(12, slot))}px`)
      .text((n) => `+${n} 冗余`);
    extra.exit().remove();
  });

  groups.exit().call((sel) => fadeOutAndRemove(sel as never, timing));
}

/** 答案区：候选窗口与历史最优两张卡，候选卡直接写“更短 ✓ / 不更短 ✕”。 */
function renderAnswer(layers: ReturnType<typeof ensureLayers>, model: ViewModel, layout: Layout, timing: Timing) {
  const title = layers.answer.selectAll<SVGTextElement, string>('text.answer-title')
    .data([layout.compact ? '' : '答案对照 · 候选窗口 vs 历史最优']);
  title.enter().append('text').attr('class', 'answer-title');
  title
    .merge(title as never)
    .attr('x', layout.bestCard.x)
    .attr('y', layout.bankTitleY)
    .attr('fill', COLORS.muted)
    .attr('font-size', `${layout.labelFont}px`)
    .attr('font-weight', '600')
    .text((d) => d);

  const cards: Array<{
    id: 'best' | 'candidate';
    rect: { x: number; y: number; w: number; h: number };
    text: string;
    range: string;
    length: number | null;
    stroke: string;
    fill: string;
    badge: string;
    badgeColor: string;
  }> = [
    {
      id: 'best',
      rect: layout.bestCard,
      text: model.answer.bestText,
      range: model.answer.bestRange,
      length: model.answer.bestLength,
      stroke: '#2dd4bf',
      fill: 'rgba(15, 118, 110, 0.28)',
      badge: model.answer.bestLength === null ? '尚无答案' : `最短 ${model.answer.bestLength}`,
      badgeColor: '#5eead4',
    },
    {
      id: 'candidate',
      rect: layout.candCard,
      text: model.answer.verdict === 'none' ? '' : model.answer.candidateText,
      range: model.answer.verdict === 'none' ? '—' : model.answer.candidateRange,
      length: model.answer.candidateLength,
      stroke: model.answer.verdict === 'reject' ? '#94a3b8' : '#fbbf24',
      fill: model.answer.verdict === 'reject' ? 'rgba(148,163,184,0.1)' : 'rgba(245, 158, 11, 0.18)',
      badge:
        model.answer.verdict === 'none'
          ? '窗口未覆盖 t'
          : model.answer.verdict === 'improve'
            ? model.answer.previousLength === null
              ? `首个答案 ✓ ${model.answer.candidateLength}`
              : `更短 ✓ ${model.answer.candidateLength}`
            : `不更短 ✕ ${model.answer.candidateLength}`,
      badgeColor:
        model.answer.verdict === 'none' ? '#64748b' : model.answer.verdict === 'improve' ? COLORS.ok : '#a1a1aa',
    },
  ];

  const groups = layers.answer.selectAll<SVGGElement, (typeof cards)[number]>('g.answer-card')
    .data(cards, (d) => d.id);

  const enter = groups.enter()
    .append('g')
    .attr('class', 'answer-card')
    .attr('data-card', (d) => d.id)
    .attr('opacity', 0);
  enter.append('rect').attr('class', 'card-bg').attr('rx', 8);
  enter.append('text').attr('class', 'card-badge').attr('text-anchor', 'end').attr('font-weight', '700');
  enter.append('text').attr('class', 'card-label').attr('font-weight', '600');
  enter.append('text').attr('class', 'card-text').attr('font-weight', '700');
  enter.append('text').attr('class', 'card-range');

  const merged = enter.merge(groups as never)
    .attr('data-verdict', (d) => (d.id === 'candidate' ? model.answer.verdict : 'none'));

  merged.interrupt('card')
    .transition('card')
    .duration(timing.duration)
    .attr('opacity', 1)
    .attr('transform', (d) => `translate(${d.rect.x}, ${d.rect.y})`);

  merged.select<SVGRectElement>('.card-bg')
    .attr('width', (d) => d.rect.w)
    .attr('height', (d) => d.rect.h)
    .attr('fill', (d) => d.fill)
    .attr('stroke', (d) => d.stroke)
    .attr('stroke-width', (d) => (d.id === 'candidate' && model.answer.verdict === 'improve' ? 2.5 : 1.5));

  merged.select<SVGTextElement>('.card-badge')
    .attr('x', (d) => d.rect.w - (layout.compact ? 6 : 10))
    .attr('y', (d) => (layout.compact ? layout.cardMetaFont + 3 : layout.cardMetaFont + 5))
    .attr('fill', (d) => d.badgeColor)
    .attr('font-size', `${layout.cardMetaFont}px`)
    .attr('opacity', (d) => (layout.compact && model.answer.verdict === 'none' && d.id === 'candidate' ? 0 : 1))
    .text((d) => d.badge);

  merged.select<SVGTextElement>('.card-label')
    .attr('x', (d) => (layout.compact ? 6 : 12))
    .attr('y', (d) => (layout.compact ? layout.cardMetaFont + 3 : layout.cardMetaFont + 5))
    .attr('fill', layout.compact ? '#cbd5e1' : COLORS.muted)
    .attr('font-size', `${layout.cardMetaFont}px`)
    .text((d) => (d.id === 'best' ? '最优' : '候选'));

  merged.select<SVGTextElement>('.card-text')
    .attr('x', (d) => (layout.compact ? 6 : 12))
    .attr('y', (d) => {
      if (layout.compact) {
        // 紧凑卡：标签在左上，子串在其下，右上是判定徽章
        return layout.cardMetaFont + layout.cardFont * 0.95 + 5;
      }
      const cy = layout.showCardRange ? d.rect.h / 2 + layout.cardFont * 0.15 : d.rect.h / 2 + layout.cardFont * 0.35;
      return cy;
    })
    .attr('fill', (d) => (d.length === null ? '#64748b' : '#f8fafc'))
    .attr('font-size', `${layout.cardFont}px`)
    .text((d) => (d.length === null ? '—' : `"${d.text}"`));

  merged.select<SVGTextElement>('.card-range')
    .attr('x', 12)
    .attr('opacity', layout.compact ? 0 : 1)
    .attr('display', layout.showCardRange ? null : 'none')
    .attr('y', (d) => d.rect.h - layout.cardMetaFont - 6)
    .attr('fill', COLORS.muted)
    .attr('font-size', `${layout.cardMetaFont}px`)
    .text((d) => (d.length === null ? '' : `区间 ${d.range} · 长度 ${d.length}`));

  groups.exit().call((sel) => fadeOutAndRemove(sel as never, timing));
}

/** 底部结论条：窗口是否覆盖、还缺什么、或最终答案。 */
function renderFooter(layers: ReturnType<typeof ensureLayers>, model: ViewModel, layout: Layout, timing: Timing) {
  const isDone = model.step.type === 'complete';
  // 结束步：窗口已经滑到 s 末尾，此时不必再谈“当前窗口覆盖与否”，只报最终答案
  const status = isDone
    ? model.step.result
      ? `✓ 最终答案「${model.step.result}」· 长度 ${model.step.minLen} · 区间 [${model.step.minStart}, ${model.step.minStart + model.step.minLen})`
      : '✕ 没有任何子串能覆盖 t'
    : model.covered
      ? '✓ 目标字符已找齐 · 可以尝试缩短'
      : `✕ 目标还没找齐 · ${model.deficits.length ? model.deficits.join('、') : '继续检查字符'}`;

  const chip = layers.labels.selectAll<SVGTextElement, string>('text.footer-chip')
    .data([status]);
  chip.enter()
    .append('text')
    .attr('class', 'footer-chip')
    .attr('text-anchor', 'middle')
    .merge(chip)
    .attr('x', layout.width / 2)
    .attr('y', layout.footerY)
    .attr('fill', model.step.type === 'complete' ? '#5eead4' : model.covered ? COLORS.ok : COLORS.bad)
    .attr('font-size', `${layout.footerFont}px`)
    .attr('font-weight', '700')
    .text((d) => d);

  // 每步焦点动作气泡：贴近焦点字符上方，说明这一步在动哪个格子。
  const focus = model.cells.find((c) => c.action);
  const bubbles = layers.labels.selectAll<SVGTextElement, { x: number; y: number; text: string }>('text.action-bubble')
    .data(focus && focus.action ? [{ x: cellCenterX(layout, focus.index), y: layout.stringY - (layout.compact ? 8 : 12), text: focus.action }] : []);
  bubbles.enter()
    .append('text')
    .attr('class', 'action-bubble')
    .attr('text-anchor', 'middle')
    .merge(bubbles)
    .attr('x', (d) => Math.max(30, Math.min(layout.width - 30, d.x)))
    .attr('y', (d) => d.y)
    .attr('fill', COLORS.accent)
    .attr('font-size', `${layout.labelFont}px`)
    .attr('font-weight', '700')
    .text((d) => d.text);
  bubbles.exit().remove();
}

/**
 * 顶部题目条：常驻展示 s 与 t，并在其中标出 t 的每个字符在 need 中的位置，
 * 避免观众每步都要回头看顶部输入框才知道“要凑什么”。
 */
function renderTitle(layers: ReturnType<typeof ensureLayers>, model: ViewModel, layout: Layout) {
  const sText = `s = "${model.s}"`;
  const tText = `t = "${model.t}"`;
  const maxW = layout.width - 32;
  const full = `${sText}    ${tText}`;
  const fontSize = layout.titleFont;
  const fits = estimateW(full, fontSize) <= maxW;

  const texts = layers.labels.selectAll<SVGTextElement, string>('text.canvas-title')
    .data([fits ? full : `${tText}（窗口长 ${model.windowLength}）`]);
  texts.enter().append('text').attr('class', 'canvas-title').attr('text-anchor', 'end')
    .merge(texts)
    .attr('x', layout.width - 16)
    .attr('y', layout.titleY)
    .attr('fill', COLORS.title)
    .attr('font-size', `${fontSize}px`)
    .attr('font-weight', '600')
    .text((d) => d);
  texts.exit().remove();
}

export function applyTimingToDom(root: HTMLElement, timing: Timing) {
  root.setAttribute('data-motion', timing.duration > 0 ? 'animated' : 'reduced');
}

/**
 * 一次渲染：所有 join 都按稳定 ID 进行，只有状态、位置和文案在变化。
 * `layout` 只在容器尺寸或输入规模变化时重算，因此相邻步骤的位置完全一致。
 */
export function renderCanvas(
  root: d3.Selection<SVGGElement, unknown, null, undefined>,
  model: ViewModel,
  layout: Layout,
  timing: Timing,
  stepKey: number,
) {
  const layers = ensureLayers(root);
  // 快速跳步时中断上一步的过渡，避免补间排队导致“追帧”。
  for (const name of ['bracket', 'cells', 'pointer', 'buckets', 'answer', 'labels']) {
    const sel = layers[name];
    sel.selectAll('*').each(function () {
      d3.select(this).interrupt('cell').interrupt('bucket').interrupt('card').interrupt('pill').interrupt('bracket').interrupt('band');
    });
  }
  root.attr('data-step-key', stepKey);

  renderTitle(layers, model, layout);
  renderWindowBand(layers, model, layout, timing);
  renderBrackets(layers, model, layout, timing);
  renderCells(layers, model, layout, timing);
  renderPointers(layers, model, layout, timing);
  renderBuckets(layers, model, layout, timing);
  renderAnswer(layers, model, layout, timing);
  renderFooter(layers, model, layout, timing);
}

export type { AlgorithmStep };
