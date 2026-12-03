/**
 * 画布布局。以容器真实像素为单位（viewBox 与容器同尺寸，1 单位 = 1px），字号不失真。
 * 所有坐标只依赖容器尺寸、字符串长度与需求种类数，不依赖当前步骤，
 * 因此相邻步骤之间元素位置完全不动。
 *
 * 垂直分区（非紧凑）：
 *   0       顶部题目条
 *   以上括号（历史最优在外，候选窗口在内）
 *   stringY 字符行 —— 教学主视点，最先占位
 *   indexY  索引
 *   ptrY    L / R 边界药丸
 *   bandTop 需求桶（左）| 答案卡（右）
 *   footerY 结论条
 *
 * 紧凑（手机 / 矮画布）：字符行 → 指针 → 需求药丸一行 → 答案条 → 结论。
 */

export const MIN_WIDTH = 620;
export const MIN_HEIGHT = 430;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Layout {
  /** viewBox 宽度：可能大于容器宽度（内容过宽时整体缩放，保证不被裁切） */
  width: number;
  /** 容器真实宽度 */
  viewW: number;
  height: number;
  compact: boolean;
  pitch: number;
  cellW: number;
  cellH: number;
  stringX: number;
  stringY: number;
  indexY: number;
  charFont: number;
  indexFont: number;
  ptrY: number;
  pillH: number;
  pillFont: number;
  bestBracketY: number;
  bestLabelY: number;
  candBracketY: number;
  candLabelY: number;
  bestStripY: number;
  /** 需求桶 */
  bucketTitleY: number;
  bucketRects: Rect[];
  bucketChipMode: boolean;
  bucketCharFont: number;
  bucketMetaFont: number;
  /** 答案 */
  bankTitleY: number;
  bestCard: Rect;
  candCard: Rect;
  cardFont: number;
  cardMetaFont: number;
  /** 答案卡是否有空间显示“区间 · 长度”一行 */
  showCardRange: boolean;
  /** 顶部题目条与底部结论条 */
  titleY: number;
  titleFont: number;
  footerY: number;
  footerFont: number;
  labelFont: number;
  /** 紧凑模式下 valid 计量点所在行（非紧凑用 bucketTitleY） */
  validY: number;
}

export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** 估算文本宽度：CJK 记 1 个字号宽，其余按 0.56 个字号宽。 */
export function estimateTextWidth(text: string, fontSize: number): number {
  let width = 0;
  for (const char of text) {
    width += /[　-鿿＀-￯]/.test(char) ? fontSize : fontSize * 0.56;
  }
  return width;
}

export const estimateW = estimateTextWidth;

export function computeLayout(containerWidth: number, containerHeight: number, charCount: number, needCount: number): Layout {
  const viewW = Math.max(1, containerWidth);
  const width = viewW;
  const height = Math.max(1, containerHeight);
  const n = Math.max(1, charCount);
  const compact = width < MIN_WIDTH || height < MIN_HEIGHT;
  const labelFont = compact ? 9 : 10;

  if (compact) return computeCompactLayout(width, height, n, needCount, labelFont);

  // —— 字符行 ——
  const maxPitch = n <= 6 ? 150 : n <= 10 ? 116 : 96;
  const pitch = clamp((width * 0.74) / n, 24, maxPitch);
  const cellW = Math.max(16, pitch - 6);
  const cellH = clamp(pitch * 0.74, 30, 92);
  const charFont = clamp(cellW * 0.46, 10, 44);
  const indexFont = clamp(pitch * 0.32, 8, 13);
  // 超长字符串保底格距 24px，内容超出容器时横向扩宽 viewBox，交给容器横向滚动
  const width2 = Math.max(width, n * 24 + 32);
  const stringX = Math.max(8, (width2 - n * pitch) / 2);
  const stringY = 96;
  const indexY = stringY + cellH + 16;
  const pillH = 19;
  const pillFont = 10;
  const ptrY = indexY + 20;

  // —— 信息带 ——
  const bandTop = ptrY + pillH + 18;
  const footerY = height - 14;
  const bandBottom = footerY - 26;
  const bandH = Math.max(60, bandBottom - bandTop);
  const titleBlock = 26;
  const areaTop = bandTop + titleBlock;
  const areaH = Math.max(48, bandH - titleBlock);

  // —— 右列：答案卡（宽度按答案文本能放下反推）——
  const bankW = clamp(width * 0.36, 230, 380);
  const bankLeft = width2 - bankW - Math.max(16, width * 0.035);
  const cardGap = clamp(areaH * 0.08, 16, 34);
  const cardH = clamp((areaH - cardGap) / 2, 44, 104);
  // 左右两列顶部对齐，形成一条共同的信息带基线
  const cardsY = areaTop;
  const bestCard: Rect = { x: bankLeft, y: cardsY, w: bankW, h: cardH };
  const candCard: Rect = { x: bankLeft, y: cardsY + cardH + cardGap, w: bankW, h: cardH };
  const cardMetaFont = clamp(cardH * 0.15, 8, 11);
  const cardFont = clamp(cardH * 0.34, 10, 24);
  // 卡高 ≥ 88 才排得下“标签行 / 子串 / 区间行”三行，否则只保留标签行与子串
  const showRange = cardH >= 88;

  // —— 左列：需求桶（每个需求字符一行：字符 → 槽位 → 计数）——
  const bucketRects: Rect[] = [];
  if (needCount > 0) {
    const areaLeft = 24;
    const areaRight = bankLeft - 20;
    const areaW = Math.max(160, areaRight - areaLeft);
    const colGap = 16;
    const cols = needCount <= 5 ? 1 : 2;
    const colWidth = Math.floor((areaW - (cols - 1) * colGap) / cols);
    const rowsInCol = Math.ceil(needCount / cols);
    const rowGap = 8;
    const rowH = clamp((areaH - (rowsInCol - 1) * rowGap) / rowsInCol, 38, 96);
    const y0 = areaTop;
    for (let i = 0; i < needCount; i++) {
      const col = i < rowsInCol ? 0 : 1;
      const row = col === 0 ? i : i - rowsInCol;
      bucketRects.push({
        x: areaLeft + col * (colWidth + colGap),
        y: y0 + row * (rowH + rowGap),
        w: colWidth,
        h: rowH,
      });
    }
  }

  return {
    width: width2,
    viewW,
    height,
    compact: false,
    pitch,
    cellW,
    cellH,
    stringX,
    stringY,
    indexY,
    charFont,
    indexFont,
    ptrY,
    pillH,
    pillFont,
    bestBracketY: stringY - 52,
    bestLabelY: stringY - 62,
    candBracketY: stringY - 24,
    candLabelY: stringY - 32,
    bestStripY: stringY + cellH + 6,
    bucketTitleY: bandTop + 14,
    bucketRects,
    bucketChipMode: false,
    bucketCharFont: 20,
    bucketMetaFont: 11,
    bankTitleY: bandTop + 14,
    bestCard,
    candCard,
    cardFont,
    cardMetaFont,
    showCardRange: showRange,
    titleY: 22,
    titleFont: 12,
    footerY,
    footerFont: 11,
    labelFont,
    validY: bandTop + 14,
  };
}

/** 紧凑布局：手机竖屏或很矮的画布。只保留看懂算法必需的层级，字号接近原生不缩放。 */
function computeCompactLayout(width: number, height: number, n: number, needCount: number, labelFont: number): Layout {
  const viewW = width;
  const pitch = clamp((width * 0.96) / n, 14, 46);
  const cellW = Math.max(12, pitch - 4);
  const cellH = clamp(pitch * 0.8, 18, 38);
  const charFont = clamp(cellW * 0.5, 8, 22);
  const indexFont = clamp(pitch * 0.4, 6, 11);
  const stringX = Math.max(4, (width - n * pitch) / 2);
  const stringY = Math.max(44, Math.round(height * 0.17));
  const indexY = stringY + cellH + 9;
  const pillH = 15;
  const pillFont = 8;
  const ptrY = indexY + 7;

  const chipH = 18;
  const chipsY = ptrY + pillH + 9;
  const answerY = chipsY + chipH + 9;
  // 结论条固定在底部，答案卡占中间剩余高度，二者不重叠
  const footerY = height - 6;
  const answerH = Math.min(58, Math.max(26, footerY - 16 - answerY));

  const bucketRects: Rect[] = [];
  if (needCount > 0) {
    const gap = 6;
    const chipW = clamp(Math.floor((width - 16 - (needCount - 1) * gap) / needCount), 40, 92);
    const shownW = needCount * chipW + (needCount - 1) * gap;
    const x0 = Math.max(8, (width - shownW) / 2);
    for (let i = 0; i < needCount; i++) {
      bucketRects.push({ x: x0 + i * (chipW + gap), y: chipsY, w: chipW, h: chipH });
    }
  }

  const halfW = (width - 24 - 8) / 2;
  // 紧凑模式不画 valid 单独一行：药丸本身已写 A✓ 2/2，再画点会挤占空间
  const validY = -999;
  return {
    width,
    viewW,
    height,
    compact: true,
    validY,
    pitch,
    cellW,
    cellH,
    stringX,
    stringY,
    indexY,
    charFont,
    indexFont,
    ptrY,
    pillH,
    pillFont,
    bestBracketY: stringY - 20,
    bestLabelY: stringY - 27,
    candBracketY: stringY - 12,
    candLabelY: stringY - 17,
    bestStripY: stringY + cellH + 3,
    bucketTitleY: 0,
    bucketRects,
    bucketChipMode: true,
    bucketCharFont: 11,
    bucketMetaFont: 8,
    bankTitleY: 0,
    bestCard: { x: 12, y: answerY, w: halfW, h: answerH },
    candCard: { x: 12 + halfW + 8, y: answerY, w: halfW, h: answerH },
    cardFont: clamp(answerH * 0.3, 9, 16),
    cardMetaFont: 8,
    showCardRange: false,
    titleY: 12,
    titleFont: 9,
    footerY,
    footerFont: 9,
    labelFont,
  };
}

export function cellCenterX(layout: Layout, index: number): number {
  return layout.stringX + (index + 0.5) * layout.pitch;
}

/** 左闭右开边界 left/right 落在格子之间的缝隙，而不是格子中心。 */
export function boundaryX(layout: Layout, index: number, charCount: number): number {
  return layout.stringX + Math.min(index, charCount) * layout.pitch;
}
