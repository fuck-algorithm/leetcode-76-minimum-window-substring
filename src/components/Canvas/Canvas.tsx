import React, { useRef, useEffect, useState } from 'react';
import * as d3 from 'd3';
import { AlgorithmStep } from '../../algorithm/minWindowSteps';
import './Canvas.css';

interface CanvasProps {
  s: string;
  t: string;
  currentStep: AlgorithmStep | null;
  stepDescription?: string;
}

const Canvas: React.FC<CanvasProps> = ({ s, t, currentStep, stepDescription }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 560 });
  const [transform, setTransform] = useState(d3.zoomIdentity);

  // 用 ResizeObserver 跟随网格重排，避免初次测量到隐藏/折叠尺寸后画布停留在 16×16。
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateDimensions = () => {
      const { width, height } = container.getBoundingClientRect();
      if (width > 0 && height > 0) {
        setDimensions({ width: Math.max(1, width - 1), height: Math.max(1, height - 1) });
      }
    };

    const observer = new ResizeObserver(updateDimensions);
    observer.observe(container);
    updateDimensions();
    return () => observer.disconnect();
  }, []);

  // D3 渲染
  useEffect(() => {
    if (!svgRef.current || !currentStep) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();
    // 画布只使用 L/R 边界卡片，不创建方向箭头 marker。
    const height = dimensions.height;
    const targetCharacterCount = currentStep.need.size;
    const width = Math.max(dimensions.width, s.length * 24 + 64, targetCharacterCount * 72 + 64);
    const charWidth = (width * 0.92) / Math.max(s.length, 1);
    const charHeight = Math.max(32, Math.min(56, height * 0.09));
    const charFontSize = Math.max(7, Math.min(14, charWidth * 0.58));
    const indexFontSize = Math.max(5, Math.min(9, charWidth * 0.48));
    const contentWidth = s.length * charWidth;
    const startX = Math.max(0, (width - contentWidth) / 2);

    const chars = Array.from(currentStep.need.keys()).sort();
    const frequencyColumns = Math.max(1, Math.min(chars.length, Math.floor((width - 32) / 72)));
    const frequencyRows = Math.ceil(chars.length / frequencyColumns);
    const freqWidth = Math.min(120, (width * 0.84) / frequencyColumns);
    const freqStartX = (width - frequencyColumns * freqWidth) / 2;
    // 分区按视口高度与频次表行数排布，保证内容留在实际绘图区内。
    const verticalScale = Math.max(0.72, Math.min(1.65, height / 560));
    const isCompactCanvas = dimensions.width < 600;
    const frequencyRowPitch = Math.min(66 * verticalScale, (height * (isCompactCanvas ? 0.28 : 0.38)) / frequencyRows);
    const frequencyScale = frequencyRowPitch / (66 * verticalScale);
    const laneY = (ratio: number) => height * ratio;
    const legendY = laneY(0.07);
    const legendItemWidth = Math.min(100, width / 4);
    const legendStartX = (width - legendItemWidth * 3) / 2;
    const operationWidth = Math.max(86, currentStep.operation.length * 12 + 24);
    const titleY = isCompactCanvas ? 20 : Math.max(laneY(0.15), 112);
    const operationY = isCompactCanvas ? 84 : titleY - 16;
    const operationX = isCompactCanvas ? dimensions.width - operationWidth - 12 : 12;
    const compactTitleY = isCompactCanvas ? 126 : titleY;
    const stringY = isCompactCanvas ? laneY(0.46) : laneY(0.28);
    const leftPointerTopY = stringY - (isCompactCanvas ? 18 : 34) * verticalScale;
    const rightPointerTopY = stringY + charHeight + (isCompactCanvas ? 58 : 44) * verticalScale;
    const frequencyAreaHeight = frequencyRows * frequencyRowPitch;
    const frequencyAreaTop = isCompactCanvas
      ? laneY(0.66)
      : Math.max(laneY(0.72), height - frequencyAreaHeight - 12);
    const freqY = frequencyAreaTop + 10 * verticalScale;
    const targetY = isCompactCanvas
      ? laneY(0.73)
      : Math.max(laneY(0.64), frequencyAreaTop - 76 * verticalScale);
    const statusY = isCompactCanvas
      ? laneY(0.56)
      : Math.max(laneY(0.52), targetY - 66 * verticalScale);
    const hasWideCanvas = width > dimensions.width + 1;
    const adjustedLegendY = legendY;
    const adjustedTitleY = titleY;
    const adjustedStringY = stringY;
    const leftPointerX = (index: number) => startX + index * charWidth;
    const rightPointerX = (index: number) => startX + index * charWidth;
    const adjustedLeftPointerTopY = Math.max(28, leftPointerTopY);
    const adjustedRightPointerBottomY = Math.min(height - 28, rightPointerTopY);
    const adjustedStatusY = statusY + (isCompactCanvas ? height * 0.57 : 0);
    const adjustedTargetY = targetY + (isCompactCanvas ? height * 0.57 : 0);
    const infoShiftY = 0;

    // 绘制图例
    const legend = svg.append('g').attr('transform', `translate(${hasWideCanvas ? (dimensions.width - width) / 2 : 0}, 0)`);
    legend.append('rect')
      .attr('x', legendStartX)
      .attr('y', adjustedLegendY - 8)
      .attr('width', 16)
      .attr('height', 12)
      .attr('rx', 2)
      .attr('fill', '#f59e0b');
    legend.append('text')
      .attr('x', legendStartX + 20)
      .attr('y', adjustedLegendY)
      .attr('fill', '#e0e0e0')
      .attr('font-size', '10px')
      .text('当前窗口');

    // 图例2: 最优解
    legend.append('rect')
      .attr('x', legendStartX + legendItemWidth)
      .attr('y', adjustedLegendY - 8)
      .attr('width', 16)
      .attr('height', 12)
      .attr('rx', 2)
      .attr('fill', '#10b981');
    legend.append('text')
      .attr('x', legendStartX + legendItemWidth + 20)
      .attr('y', adjustedLegendY)
      .attr('fill', '#e0e0e0')
      .attr('font-size', '10px')
      .text('当前最优解');

    // 图例3: 窗口外字符
    legend.append('rect')
      .attr('x', legendStartX + legendItemWidth * 2)
      .attr('y', adjustedLegendY - 8)
      .attr('width', 16)
      .attr('height', 12)
      .attr('rx', 2)
      .attr('fill', '#374151');
    legend.append('text')
      .attr('x', legendStartX + legendItemWidth * 2 + 20)
      .attr('y', adjustedLegendY)
      .attr('fill', '#e0e0e0')
      .attr('font-size', '10px')
      .text('窗口外');

    // 创建主容器
    const g = svg.append('g')
      .attr('class', 'main-group')
      .attr('transform', transform.toString());

    const { left, right, minStart, minLen } = currentStep;
    const windowByChar = new Map<string, number>();
    for (let index = left; index < right; index++) {
      const char = s[index];
      windowByChar.set(char, (windowByChar.get(char) || 0) + 1);
    }

    // 操作徽标与本步指向的字符索引，让文字解释能对应到具体格子。
    const titleMaxChars = Math.max(8, Math.floor((width - operationWidth - 40) / 7));
    const sourceTitle = `源字符串 s = "${s}"`;
    const displayTitle = sourceTitle.length > titleMaxChars
      ? `${sourceTitle.slice(0, titleMaxChars - 1)}…`
      : sourceTitle;
    const focusIndex = currentStep.currentIndex;

    // 标题与操作徽标分行居中，避免标题被浮层遮挡。
    g.append('text')
      .attr('class', 'canvas-source-title')
      .attr('x', isCompactCanvas ? width / 2 : width - 12)
      .attr('y', compactTitleY)
      .attr('text-anchor', isCompactCanvas ? 'middle' : 'end')
      .attr('fill', '#e0e0e0')
      .attr('font-size', '12px')
      .attr('font-weight', '600')
      .text(displayTitle)
      .append('title')
      .text(sourceTitle);
    const focusX = focusIndex === undefined
      ? width / 2
      : startX + focusIndex * charWidth + (charWidth - 4) / 2;
    g.append('rect')
      .attr('class', 'operation-badge')
      .attr('data-operation', currentStep.type)
      .attr('data-operation-anchor', 'true')
      .attr('x', operationX)
      .attr('y', operationY)
      .attr('width', operationWidth)
      .attr('height', 22)
      .attr('rx', 11)
      .attr('fill', '#1f6b57')
      .attr('stroke', '#34d399');
    g.append('text')
      .attr('class', 'operation-badge-text')
      .attr('x', operationX + operationWidth / 2)
      .attr('y', operationY + 15)
      .attr('text-anchor', 'middle')
      .attr('fill', '#ecfdf5')
      .attr('font-size', '10px')
      .attr('font-weight', '700')
      .text(currentStep.operation);

    if (focusIndex !== undefined && focusIndex >= 0 && focusIndex < s.length && currentStep.type !== 'compare') {
      const sharesLeftPointer = focusIndex === currentStep.left;
      g.append('text')
        .attr('class', 'focus-index-label')
        .attr('x', focusX + (sharesLeftPointer ? 18 : 0))
        .attr('y', adjustedStringY - 27 + infoShiftY)
        .attr('text-anchor', sharesLeftPointer ? 'start' : 'middle')
        .attr('fill', '#fbbf24')
        .attr('font-size', '10px')
        .attr('font-weight', '700')
        .text(`${currentStep.type === 'shrink' ? '移出' : currentStep.type === 'found' ? '记录候选' : currentStep.type === 'skip' ? '跳过' : currentStep.type === 'expand' ? '加入' : '读取'} [${focusIndex}]`);
    }

    // 绘制窗口背景
    if (right > left) {
      g.append('rect')
        .attr('x', startX + left * charWidth - 4)
        .attr('y', adjustedStringY - 8)
        .attr('width', (right - left) * charWidth + 8)
        .attr('height', charHeight + 16)
        .attr('rx', 8)
        .attr('fill', 'rgba(245, 158, 11, 0.15)')
        .attr('stroke', '#f59e0b')
        .attr('stroke-width', 2)
        .attr('stroke-dasharray', '5,3');
    }

    // 历史最优答案使用字符行上方的范围标记，避免覆盖当前窗口字符填色。
    if (minStart >= 0 && minLen !== Infinity) {
      const bestStartX = startX + minStart * charWidth - 2;
      const bestEndX = startX + (minStart + minLen) * charWidth - 2;
      const bestRangeLabel = `历史最优 [${minStart}, ${minStart + minLen}) · ${s.substring(minStart, minStart + minLen)}`;
      const bestRangeLabelWidth = bestRangeLabel.length * 5.4;
      if (bestRangeLabelWidth <= Math.min(width * 0.72, minLen * charWidth + 32)) {
        g.append('text')
          .attr('class', 'best-window-range-label')
          .attr('x', (bestStartX + bestEndX) / 2)
          .attr('y', adjustedStringY - 18)
          .attr('text-anchor', 'middle')
          .attr('fill', '#6ee7b7')
          .attr('font-size', '9px')
          .attr('font-weight', '700')
          .text(bestRangeLabel);
      }
    }

    const bestWindowLabel = minStart >= 0 && minLen !== Infinity
      ? `历史最优 [${minStart}, ${minStart + minLen}) · ${s.substring(minStart, minStart + minLen)}`
      : '历史最优：尚无';
    const currentWindowLabel = `当前窗口 [${left}, ${right}) · ${right > left ? s.substring(left, right) : '空'}`;
    const currentWindowLabelY = adjustedStringY + charHeight + 36;
    const labelHalfWidth = Math.max(currentWindowLabel.length, bestWindowLabel.length) * 5.8;
    const labelMinX = labelHalfWidth + 4;
    const labelMaxX = Math.max(labelMinX, width - labelHalfWidth - 4);
    const labelsX = Math.max(labelMinX, Math.min(labelMaxX, focusX));
    g.append('text')
      .attr('class', 'current-window-label')
      .attr('x', labelsX)
      .attr('y', currentWindowLabelY)
      .attr('text-anchor', 'middle')
      .attr('fill', '#fcd34d')
      .attr('font-size', '9px')
      .attr('font-weight', '700')
      .text(currentWindowLabel);
    g.append('text')
      .attr('class', 'best-window-label')
      .attr('x', labelsX)
      .attr('y', currentWindowLabelY + 16)
      .attr('text-anchor', 'middle')
      .attr('fill', '#6ee7b7')
      .attr('font-size', '9px')
      .attr('font-weight', '700')
      .text(bestWindowLabel);

    // 绘制字符；当前窗口橙色填充始终优先，历史最优只用绿色上沿标记。
    const charGroup = g.selectAll('.char-group')
      .data(s.split(''))
      .enter()
      .append('g')
      .attr('class', 'char-group')
      .attr('data-character-index', (_, i) => i)
      .attr('transform', (_, i) => `translate(${startX + i * charWidth}, ${adjustedStringY})`);

    charGroup.append('rect')
      .attr('width', charWidth - 4)
      .attr('height', charHeight)
      .attr('rx', 6)
      .attr('fill', (_, i) => {
        if (i >= left && i < right) return '#f59e0b';
        if (minStart >= 0 && minLen !== Infinity && i >= minStart && i < minStart + minLen) return '#10b981';
        return '#374151';
      })
      .attr('stroke', (_, i) => {
        if (i >= left && i < right) return '#d97706';
        if (minStart >= 0 && minLen !== Infinity && i >= minStart && i < minStart + minLen) return '#059669';
        return '#4b5563';
      })
      .attr('stroke-width', 2);

    charGroup.append('text')
      .attr('x', (charWidth - 4) / 2)
      .attr('y', charHeight / 2 + 4)
      .attr('text-anchor', 'middle')
      .attr('fill', (_, i) => {
        if (i >= left && i < right) return '#111827';
        if (minStart >= 0 && minLen !== Infinity && i >= minStart && i < minStart + minLen) return '#111827';
        return '#e0e0e0';
      })
      .attr('font-size', `${charFontSize}px`)
      .attr('font-weight', '700')
      .text(d => d);

    // 绘制索引
    charGroup.append('text')
      .attr('x', (charWidth - 4) / 2)
      .attr('y', charHeight + 12)
      .attr('text-anchor', 'middle')
      .attr('fill', '#6b7280')
      .attr('font-size', `${indexFontSize}px`)
      .text((_, i) => i.toString());

    // L 和 R 卡片固定贴着半开区间的起止边界，不再用三角装饰模拟方向箭头。
    g.append('g')
      .attr('class', 'pointer-left')
      .attr('data-pointer-index', left)
      .attr('transform', `translate(${Math.max(12, Math.min(width - 12, leftPointerX(left)))}, ${Math.max(34, adjustedLeftPointerTopY)})`)
      .call(g => {
        g.append('rect')
          .attr('x', -12)
          .attr('y', -10)
          .attr('width', 24)
          .attr('height', 16)
          .attr('rx', 3)
          .attr('fill', '#f59e0b');
        g.append('text')
          .attr('text-anchor', 'middle')
          .attr('y', 3)
          .attr('fill', '#111827')
          .attr('font-size', '10px')
          .attr('font-weight', '700')
          .text('L');
      });

    // R 标记半开窗口的排他边界，即下一个不包含的字符位置。
    {
      g.append('g')
        .attr('class', 'pointer-right')
        .attr('transform', `translate(${Math.max(12, Math.min(width - 12, rightPointerX(right)) - 2)}, ${Math.min(height - 28, adjustedRightPointerBottomY)})`)
        .attr('data-pointer-index', right)
        .attr('data-boundary-x', rightPointerX(right))
        .call(g => {
          g.append('rect')
            .attr('x', -12)
            .attr('y', -6)
            .attr('width', 24)
            .attr('height', 16)
            .attr('rx', 3)
            .attr('fill', '#10b981');
          g.append('text')
            .attr('text-anchor', 'middle')
            .attr('y', 7)
            .attr('fill', 'white')
            .attr('font-size', '10px')
            .attr('font-weight', '700')
            .text('R');
          g.append('text')
            .attr('class', 'right-boundary-caption')
            .attr('text-anchor', 'start')
            .attr('x', 15)
            .attr('y', 7)
            .attr('fill', '#a7f3d0')
            .attr('font-size', '9px')
            .text('不含');
        });
    }

    // 计算窗口是否满足条件
    const isWindowValid = currentStep.valid === currentStep.need.size && currentStep.need.size > 0;
    
    // 绘制窗口状态徽章
    const statusText = isWindowValid ? '窗口满足条件 ✓' : '窗口不满足条件 ✗';
    const statusColor = isWindowValid ? '#10b981' : '#ef4444';
    const statusBgColor = isWindowValid ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)';
    
    const statusWidth = statusText.length * 12 + 20;
    const statusX = (width - statusWidth) / 2;
    const resultText = currentStep.type === 'complete'
      ? currentStep.result
        ? `结果 ${currentStep.result} · [${currentStep.minStart}, ${currentStep.minStart + currentStep.minLen}) · 长度 ${currentStep.minLen}`
        : '结果为空 · 不存在覆盖窗口'
      : '';
    const bestLabel = minStart >= 0 && minLen !== Infinity
      ? `历史最优 [${minStart}, ${minStart + minLen}) · ${s.substring(minStart, minStart + minLen)}`
      : '历史最优：尚无';
    
    g.append('rect')
      .attr('x', statusX)
      .attr('y', adjustedStatusY + 8 + infoShiftY)
      .attr('width', statusWidth)
      .attr('height', 22)
      .attr('rx', 11)
      .attr('fill', statusBgColor)
      .attr('stroke', statusColor)
      .attr('stroke-width', 2);

    g.append('text')
      .attr('x', width / 2)
      .attr('y', adjustedStatusY + 23 + infoShiftY)
      .attr('text-anchor', 'middle')
      .attr('fill', statusColor)
      .attr('font-size', '11px')
      .attr('font-weight', '600')
      .text(statusText);
    if (resultText) {
      g.append('rect')
        .attr('class', 'final-result-card')
        .attr('x', Math.max(12, width / 2 - Math.min(width - 24, resultText.length * 7 + 24) / 2))
        .attr('y', adjustedStatusY + 42 + infoShiftY)
        .attr('width', Math.min(width - 24, resultText.length * 7 + 24))
        .attr('height', 26)
        .attr('rx', 8)
        .attr('fill', '#064e3b')
        .attr('stroke', '#34d399');
      g.append('text')
        .attr('class', 'final-result-text')
        .attr('x', width / 2)
        .attr('y', adjustedStatusY + 59 + infoShiftY)
        .attr('text-anchor', 'middle')
        .attr('fill', '#d1fae5')
        .attr('font-size', '10px')
        .attr('font-weight', '700')
        .text(resultText);
    }

    // 绘制目标字符串
    g.append('text')
      .attr('x', width / 2)
      .attr('y', adjustedTargetY + 24 + infoShiftY)
      .attr('text-anchor', 'middle')
      .attr('fill', '#e0e0e0')
      .attr('font-size', '12px')
      .attr('font-weight', '600')
      .text(`valid = ${currentStep.valid} / ${currentStep.need.size} 种字符达标`);
    g.append('text')
      .attr('x', width / 2)
      .attr('y', adjustedTargetY + 38 + infoShiftY)
      .attr('text-anchor', 'middle')
      .attr('fill', '#9ca3af')
      .attr('font-size', '10px')
      .text(`目标 t = "${t}" · 每种字符的频次达标才计 1`);

    // 绘制字符频次对比
    const needMap = currentStep.need;
    const windowMap = currentStep.window;
    chars.forEach((char, i) => {
      const row = Math.floor(i / frequencyColumns);
      const column = i % frequencyColumns;
      const x = freqStartX + column * freqWidth;
      const rowY = freqY + row * frequencyRowPitch;
      const needCount = needMap.get(char) || 0;
      const windowCount = windowMap.get(char) || 0;
      const isMatched = windowCount >= needCount;

      // 字符标签
      g.append('text')
        .attr('x', x + freqWidth / 2)
        .attr('y', rowY + infoShiftY)
        .attr('text-anchor', 'middle')
        .attr('fill', '#fbbf24')
        .attr('font-size', '13px')
        .attr('font-weight', '700')
        .text(char);

      // 需要的数量
      g.append('rect')
        .attr('x', x + 5)
        .attr('y', rowY + 6 * frequencyScale + infoShiftY)
        .attr('width', freqWidth - 10)
        .attr('height', 16 * frequencyScale)
        .attr('rx', 3)
        .attr('fill', '#374151')
        .attr('stroke', '#4b5563');

      g.append('text')
        .attr('x', x + freqWidth / 2)
        .attr('y', rowY + 17 * frequencyScale + infoShiftY)
        .attr('text-anchor', 'middle')
        .attr('fill', '#9ca3af')
        .attr('font-size', '9px')
        .text(`需要: ${needCount}`);

      // 窗口中的数量
      g.append('rect')
        .attr('x', x + 5)
        .attr('y', rowY + 26 * frequencyScale + infoShiftY)
        .attr('width', freqWidth - 10)
        .attr('height', 16 * frequencyScale)
        .attr('rx', 3)
        .attr('fill', isMatched ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.3)')
        .attr('stroke', isMatched ? '#10b981' : '#f59e0b');

      g.append('text')
        .attr('x', x + freqWidth / 2)
        .attr('y', rowY + 37 * frequencyScale + infoShiftY)
        .attr('text-anchor', 'middle')
        .attr('fill', isMatched ? '#10b981' : '#f59e0b')
        .attr('font-size', '9px')
        .attr('font-weight', '600')
        .text(`窗口: ${windowCount}`);

      // 匹配标记
      g.append('text')
        .attr('x', x + freqWidth / 2)
        .attr('y', rowY + 52 * frequencyScale + infoShiftY)
        .attr('text-anchor', 'middle')
        .attr('fill', isMatched ? '#10b981' : '#fbbf24')
        .attr('font-size', '9px')
        .attr('font-weight', '700')
        .text(isMatched ? '达标' : `差 ${Math.max(0, needCount - windowCount)}`);
    });

    // 缩放功能
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.5, 3])
      .on('zoom', (event) => {
        setTransform(event.transform);
        g.attr('transform', event.transform.toString());
      });

    svg.call(zoom).on('wheel.zoom', null)
      .on('wheel.canvas-pan', (event) => {
        if (!hasWideCanvas) return;
        event.preventDefault();
        const delta = event.shiftKey || Math.abs(event.deltaX) < Math.abs(event.deltaY)
          ? event.deltaX + event.deltaY
          : event.deltaX;
        const container = containerRef.current;
        if (container) container.scrollLeft += delta;
      });
    svg.attr('viewBox', `0 0 ${width} ${height}`)
      .attr('width', width)
      .attr('height', '100%')
      .attr('preserveAspectRatio', 'none')
      .style('width', hasWideCanvas ? `${width}px` : '100%');

  }, [s, t, currentStep, dimensions, transform]);

  return (
    <div className="canvas-container" ref={containerRef}>
      <section className="canvas-step-explainer" aria-live="polite" aria-label="当前步骤说明">
        <span className="canvas-step-kicker">当前步骤 · {currentStep?.operation ?? '等待开始'}</span>
        <p>{stepDescription ?? '点击下一步，开始观察窗口如何扩张。'}</p>
      </section>
      <svg
        ref={svgRef}
        width={Math.max(dimensions.width, s.length * 24 + 64, (currentStep?.need.size ?? 0) * 72 + 64)}
        height="100%"
        viewBox={`0 0 ${Math.max(dimensions.width, s.length * 24 + 64, (currentStep?.need.size ?? 0) * 72 + 64)} ${dimensions.height}`}
        className="algorithm-canvas"
      />
      <div className="canvas-hint">
        拖拽平移 | 滚轮缩放
      </div>
    </div>
  );
};

export default Canvas;
