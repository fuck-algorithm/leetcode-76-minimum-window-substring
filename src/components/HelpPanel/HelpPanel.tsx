import React from 'react';
import './HelpPanel.css';

interface HelpPanelProps {
  onClose: () => void;
}

const HelpPanel: React.FC<HelpPanelProps> = ({ onClose }) => {
  return (
    <div className="help-overlay" onClick={onClose}>
      <div className="help-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="help-header">
          <h2>💡 使用指南</h2>
          <button className="help-close" onClick={onClose}>✕</button>
        </div>

        <div className="help-content">
          <section className="help-section">
            <h3>🎯 算法说明</h3>
            <p>
              <strong>窗口使用左闭右开区间 [L, R)</strong>：L 指向第一个纳入字符，R 指向下一个不纳入的位置，
              所以窗口长度是 R − L。valid 是“已达标的不同字符种类数”；只有某字符频次从不足跨到需求值时才增加。
            </p>
            <p>
              先移动 R 扩大窗口；valid 达到 need 的种类数后，记录并比较候选答案，再移动 L 移除字符，
              直到某个需求再次不足。整体时间复杂度为 <code>O(m+n)</code>。
            </p>
            <div className="help-complexity">
              <div>⏱ <strong>时间复杂度：</strong>O(m + n)</div>
              <div>💾 <strong>空间复杂度：</strong>O(k)，k 为字符集大小</div>
            </div>
          </section>

          <section className="help-section">
            <h3>🎮 控制说明</h3>
            <div className="help-controls">
              <div className="help-control-item">
                <span className="help-icon">▶/⏸</span>
                <span>自动播放/暂停算法演示</span>
              </div>
              <div className="help-control-item">
                <span className="help-icon">←/→</span>
                <span>手动切换到上一步/下一步</span>
              </div>
              <div className="help-control-item">
                <span className="help-icon">↺</span>
                <span>重置到初始状态</span>
              </div>
              <div className="help-control-item">
                <span className="help-icon">🎚</span>
                <span>调节播放速度（0.5x - 3.0x）</span>
              </div>
              <div className="help-control-item">
                <span className="help-icon">📊</span>
                <span>拖动进度条跳转到任意步骤</span>
              </div>
            </div>
          </section>

          <section className="help-section">
            <h3>⌨️ 键盘快捷键</h3>
            <div className="help-shortcuts">
              <div className="help-shortcut">
                <kbd>Space</kbd>
                <span>播放/暂停</span>
              </div>
              <div className="help-shortcut">
                <kbd>←</kbd> <kbd>→</kbd>
                <span>上一步/下一步</span>
              </div>
              <div className="help-shortcut">
                <kbd>R</kbd>
                <span>重置</span>
              </div>
              <div className="help-shortcut">
                <kbd>?</kbd>
                <span>显示/隐藏帮助</span>
              </div>
              <div className="help-shortcut">
                <kbd>Esc</kbd>
                <span>关闭弹窗</span>
              </div>
            </div>
          </section>

          <section className="help-section">
            <h3>🖼 画布怎么读</h3>
            <div className="help-controls">
              <div className="help-control-item">
                <span className="help-icon">▭</span>
                <span><strong>需求桶</strong>：t 里的每种字符一行，槽位个数就是需求量；窗口收到的副本逐个点亮槽位，全亮即“这类字符达标”。</span>
              </div>
              <div className="help-control-item">
                <span className="help-icon">▣</span>
                <span><strong>已满足的字符种类</strong>：例如 2/3 表示 t 中 3 类字符已有 2 类达到所需数量；每行需求桶填满一行，就让计数加 1。代码变量名叫 <code>valid</code>。</span>
              </div>
              <div className="help-control-item">
                <span className="help-icon">L</span>
                <span><strong>L 窗口起点（含）</strong>：药丸后面直接写着 <code>✓ 可移</code> / <code>✕ 移走即失效</code>，说明移走 s[L] 会不会丢掉覆盖。</span>
              </div>
              <div className="help-control-item">
                <span className="help-icon">R</span>
                <span><strong>R 下一个待读（不含）</strong>：窗口是左闭右开 [L, R)，长度 = R − L。</span>
              </div>
              <div className="help-control-item">
                <span className="help-icon">⤒</span>
                <span><strong>上方双层括号</strong>：内层是当前候选窗口，外层是历史最优；两者同时出现时可以直接看出谁更短。</span>
              </div>
              <div className="help-control-item">
                <span className="help-icon">◫</span>
                <span><strong>答案对照</strong>：候选卡会标“更短 ✓ / 不更短 ✕”，被记录的最短结果进到最优卡。</span>
              </div>
            </div>
          </section>

          <section className="help-section">
            <h3>🎨 颜色说明</h3>
            <div className="help-colors">
              <div className="help-color-item">
                <span className="help-color-box" style={{background: '#f59e0b'}}></span>
                <span><strong>橙色：</strong>当前窗口内的字符</span>
              </div>
              <div className="help-color-item">
                <span className="help-color-box" style={{background: '#0f766e', border: '1px solid #2dd4bf'}}></span>
                <span><strong>青绿：</strong>历史最优子串覆盖的字符</span>
              </div>
              <div className="help-color-item">
                <span className="help-color-box" style={{background: '#334155'}}></span>
                <span><strong>深灰：</strong>已扫描但已滑出窗口的字符（看得到扫描轨迹）</span>
              </div>
              <div className="help-color-item">
                <span className="help-color-box" style={{background: '#1e293b', border: '1px solid #334155'}}></span>
                <span><strong>更深的灰：</strong>R 还没读到的字符</span>
              </div>
            </div>
          </section>

          <section className="help-section help-tip">
            <strong>💡 学习建议：</strong>
            <p>
              建议先从简单示例开始，观察每一步的变化。理解窗口扩张和收缩的时机，
              以及如何判断窗口是否满足条件。可以尝试自己预测下一步会发生什么！
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};

export default HelpPanel;
