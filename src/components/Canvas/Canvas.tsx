import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { AlgorithmStep } from '../../algorithm/minWindowSteps';
import { computeLayout } from './layout';
import { buildViewModel } from './viewModel';
import { applyTimingToDom, renderCanvas, resolveTiming } from './render';
import './Canvas.css';

interface CanvasProps {
  s: string;
  t: string;
  currentStep: AlgorithmStep | null;
  stepDescription?: string;
  stepIndex: number;
  focusMode: boolean;
  onToggleFocus: () => void;
}

const Canvas: React.FC<CanvasProps> = ({ s, t, currentStep, stepDescription, stepIndex, focusMode, onToggleFocus }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const rootRef = useRef<SVGGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 900, height: 620 });
  const prevStepIndex = useRef(stepIndex);

  // 用 ResizeObserver 跟随网格重排；容器尺寸变化才重算布局，步骤切换不重算。
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const update = () => {
      // 宽度取容器（不含滚动内容宽度），高度取 SVG 可用区，避免“加宽后反馈再测量”的死循环
      const svgBox = svgRef.current?.getBoundingClientRect();
      if (!svgBox) return;
      const w = container.clientWidth;
      if (w > 0 && svgBox.height > 0) {
        setSize({ width: Math.round(w), height: Math.round(svgBox.height) });
      }
    };
    const observer = new ResizeObserver(update);
    observer.observe(container);
    if (svgRef.current) observer.observe(svgRef.current);
    update();
    return () => observer.disconnect();
  }, []);

  const layout = useMemo(
    () => computeLayout(size.width, size.height, s.length, currentStep?.need.size ?? 0),
    [size.width, size.height, s.length, currentStep?.need.size],
  );

  const model = useMemo(
    () => (currentStep ? buildViewModel(s, t, currentStep) : null),
    [s, t, currentStep],
  );

  useEffect(() => {
    if (!svgRef.current || !rootRef.current || !model) return;
    const root = d3.select<SVGGElement, unknown>(rootRef.current);
    const timing = resolveTiming();
    applyTimingToDom(containerRef.current!, timing);
    // 跳步（非相邻）时直接落位，不播放过渡；逐帧前进/后退才做平滑过渡。
    const jumped = Math.abs(stepIndex - prevStepIndex.current) > 1;
    renderCanvas(root, model, layout, jumped ? { duration: 0 } : timing, stepIndex);
    prevStepIndex.current = stepIndex;
    const wide = layout.width > layout.viewW + 1;
    svgRef.current.setAttribute('viewBox', `0 0 ${layout.width} ${layout.height}`);
    svgRef.current.setAttribute('preserveAspectRatio', 'none');
    // 内容比容器宽时给出真实像素宽度，容器横向滚动；否则让 SVG 铺满容器
    svgRef.current.style.width = wide ? `${layout.width}px` : '100%';
  }, [model, layout, stepIndex]);

  return (
    <div className="canvas-container" ref={containerRef}>
      <header className="canvas-head">
        <button className={`canvas-focus-toggle ${focusMode ? 'active' : ''}`} onClick={onToggleFocus} aria-pressed={focusMode} title="放大算法画布，暂时隐藏代码面板">
          {focusMode ? '退出专注' : '专注画布'}
        </button>
        <div className="canvas-legend" aria-label="图例">
          <span className="legend-item"><i className="swatch swatch-window" />窗口内</span>
          <span className="legend-item"><i className="swatch swatch-best" />之前最短答案</span>
          <span className="legend-item"><i className="swatch swatch-scanned" />已扫描</span>
          <span className="legend-item"><i className="swatch swatch-unread" />未读取</span>
        </div>
        <span className="canvas-step-kicker">{currentStep?.operation ?? '等待开始'}</span>
      </header>
      <nav className="algorithm-roadmap" aria-label="算法流程">
        {(['准备目标', '向右收集', '检查并记录', '向左缩短', '返回答案'] as const).map((phase, index, phases) => {
          const activeIndex = phases.indexOf(model?.phase ?? '准备目标');
          return (
            <span key={phase} className={`roadmap-phase ${activeIndex === index ? 'active' : ''} ${index < activeIndex ? 'done' : ''}`}>
              <b>{index + 1}</b>{phase}
            </span>
          );
        })}
      </nav>
      <svg ref={svgRef} className="algorithm-canvas" role="img" aria-label="滑动窗口算法画布">
        <g ref={rootRef} className="canvas-root" />
      </svg>
      <section className="canvas-step-explainer" aria-live="polite" aria-label="当前步骤说明">
        <p className="window-summary"><strong>{model?.phase ?? '准备目标'}</strong><span>{model?.windowSummary ?? '先满足 t 中每种字符的需求，再比较并缩短窗口。'}</span></p>
        <p className="step-narration">{stepDescription ?? '点击下一步，观察窗口如何先扩张到覆盖 t，再收缩到最短。'}</p>
      </section>
    </div>
  );
};

export default Canvas;
