import React, { useState, useEffect } from 'react';
import './Tutorial.css';

interface TutorialProps {
  onClose: () => void;
}

const Tutorial: React.FC<TutorialProps> = ({ onClose }) => {
  const [currentStep, setCurrentStep] = useState(0);

  const steps = [
    {
      title: '欢迎使用滑动窗口算法可视化！',
      content: '这个工具将帮助你理解 LeetCode 76 题「最小覆盖子串」的解题思路。让我们开始一个快速教程吧！',
    },
    {
      title: '什么是滑动窗口？',
      content: '滑动窗口是一种常用算法技巧，通过维护一个窗口在数组/字符串上滑动，来解决子数组/子串问题。它可以将暴力解法的 O(n²) 优化到 O(n)。',
    },
    {
      title: '理解问题',
      content: '给定源字符串 s 和目标字符串 t，我们需要找到 s 中包含 t 所有字符的最短子串。例如：s="ADOBECODEBANC", t="ABC"，答案是 "BANC"。',
    },
    {
      title: '先扩张，再收缩',
      content: 'R 向右移动、把字符收进窗口，直到窗口覆盖 t 的所有字符；此时窗口“满足条件”。然后 L 向右移动、逐个移出左端字符，直到窗口不再覆盖 t——收缩前的最后一个窗口就是这一轮的最短候选。',
    },
    {
      title: '看懂需求桶',
      content: '画布下方的需求桶把 t 拆成一个个槽位：t="AABC" 就画出 A 两个槽、B 一个、C 一个。窗口收到一个字符就点亮一个槽位，四个槽全亮时 valid 达到 t 的种类数，窗口才算覆盖成功。',
    },
    {
      title: '看懂两个指针',
      content: 'L 药丸写着“窗口起点（含）”，R 药丸写着“下一个待读（不含）”，所以窗口是左闭右开区间，长度 = R − L。L 药丸还会提示“可移 / 移走即失效”，提前告诉你收缩能不能继续。',
    },
    {
      title: '看懂答案对照',
      content: '右侧两张卡：上面是历史最优，下面是把当前窗口当候选时的判断——绿色 ✓ 说明它比最优更短并被记录，灰色 ✕ 说明不更短。字符行上方的双层括号同时标出候选窗口和历史最优的位置。',
    },
    {
      title: '控制按钮',
      content: '使用播放/暂停按钮自动演示，或使用上一步/下一步按钮手动控制。你还可以调整播放速度，拖动进度条跳转到任意步骤。',
    },
    {
      title: '代码同步',
      content: '右侧代码面板会高亮显示当前执行的代码行，并显示变量的实时值，就像真正的调试器一样！',
    },
    {
      title: '键盘快捷键',
      content: '按 Space 键播放/暂停，← → 键切换步骤，R 键重置。按 ? 键随时查看帮助。',
    },
    {
      title: '开始探索！',
      content: '教程结束！现在你可以尝试运行算法，或者选择不同的预设示例来深入理解滑动窗口算法。祝学习愉快！',
    },
  ];

  const currentStepData = steps[currentStep];

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      handleClose();
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleClose = () => {
    localStorage.setItem('tutorial-completed', 'true');
    onClose();
  };

  const handleSkip = () => {
    localStorage.setItem('tutorial-completed', 'true');
    onClose();
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleSkip();
      } else if (e.key === 'ArrowRight') {
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        handlePrev();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentStep]);

  return (
    <div className="tutorial-overlay">
      <div className="tutorial-dialog">
        <div className="tutorial-header">
          <h2>{currentStepData.title}</h2>
          <button className="tutorial-close" onClick={handleSkip} aria-label="关闭教程">
            ✕
          </button>
        </div>

        <div className="tutorial-body">
          <p>{currentStepData.content}</p>
        </div>

        <div className="tutorial-footer">
          <div className="tutorial-progress">
            {steps.map((_, index) => (
              <div
                key={index}
                className={`tutorial-dot ${index === currentStep ? 'active' : ''} ${index < currentStep ? 'completed' : ''}`}
                onClick={() => setCurrentStep(index)}
              />
            ))}
          </div>

          <div className="tutorial-actions">
            <button className="tutorial-btn secondary" onClick={handleSkip}>
              跳过教程
            </button>
            
            <div className="tutorial-nav">
              <button
                className="tutorial-btn"
                onClick={handlePrev}
                disabled={currentStep === 0}
              >
                上一步
              </button>
              <button className="tutorial-btn primary" onClick={handleNext}>
                {currentStep === steps.length - 1 ? '开始使用' : '下一步'}
              </button>
            </div>
          </div>
        </div>

        <div className="tutorial-hint">
          提示：按 ← → 键切换步骤，Esc 键跳过
        </div>
      </div>
    </div>
  );
};

export default Tutorial;
