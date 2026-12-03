import React, { useEffect, useState } from 'react';
import Prism from 'prismjs';
import 'prismjs/components/prism-javascript';
import 'prismjs/components/prism-python';
import 'prismjs/components/prism-java';
import 'prismjs/components/prism-go';
import { algorithmCodes, CodeLanguage, languageOptions } from '../../data/algorithmCode';
import { getCodeLanguage, setCodeLanguage } from '../../utils/storage';
import { AlgorithmStep } from '../../algorithm/minWindowSteps';
import { selectStepVariables } from '../../algorithm/stepVariables';
import './CodePanel.css';

interface CodePanelProps {
  currentStep: AlgorithmStep | null;
}

const STEP_LABELS: Record<string, string> = {
  init: '先看目标要什么',
  read: '看下一个字符',
  advance: '把字符纳入当前子串',
  skip: '跳过不需要的字符',
  expand: '更新目标字符数量',
  match: '这种字符已经够了',
  compare: '比较哪段更短',
  found: '保存目前最短的一段',
  'move-left': '尝试从左边缩短',
  shrink: '移除最左边的字符',
  invalidate: '目标字符不够了，停止缩短',
  complete: '最短答案找到了',
};

const CodePanel: React.FC<CodePanelProps> = ({ currentStep }) => {
  const [language, setLanguage] = useState<CodeLanguage>('java');

  useEffect(() => {
    getCodeLanguage().then((lang) => {
      if (lang && algorithmCodes[lang as CodeLanguage]) {
        setLanguage(lang as CodeLanguage);
      }
    });
  }, []);

  useEffect(() => {
    Prism.highlightAll();
  }, [language]);

  const handleLanguageChange = (newLang: CodeLanguage) => {
    setLanguage(newLang);
    setCodeLanguage(newLang);
  };

  const codeData = algorithmCodes[language];
  const stepType = currentStep?.type ?? '';
  // 当前执行行：单行高亮
  const activeLine = currentStep ? codeData.stepToActiveLine[stepType] : undefined;
  // 相关行区间：淡色提示
  const relatedLines = currentStep ? codeData.stepToRelatedLines[stepType] || [] : [];

  const getPrismLanguage = (lang: CodeLanguage): string => {
    const map: Record<CodeLanguage, string> = {
      javascript: 'javascript',
      python: 'python',
      java: 'java',
      golang: 'go',
    };
    return map[lang];
  };

  // 滚动到当前 active 行
  useEffect(() => {
    if (activeLine !== undefined) {
      const el = document.querySelector(`.code-line[data-line="${activeLine}"]`);
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [activeLine, language]);

  const vars = currentStep?.variables;
  const watchedVariables = currentStep ? selectStepVariables(currentStep) : [];

  return (
    <div className="code-panel">
      <div className="code-header">
        <h3>算法代码</h3>
        <div className="language-tabs">
          {languageOptions.map((opt) => (
            <button
              key={opt.value}
              className={`lang-tab ${language === opt.value ? 'active' : ''}`}
              onClick={() => handleLanguageChange(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {vars && (
        <div className="variables-panel">
          <div className="variables-panel-title">
            变量状态{stepType ? ` · ${STEP_LABELS[stepType] ?? stepType}` : ''}
          </div>
          <div className="variables-grid">
            {watchedVariables.map(({ name, value }) => (
              <div className="var-chip" key={name}>
                <span className="var-key">{name}</span>
                <span className="var-val">{value}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="code-container">
        <div className="code-lines">
          {codeData.lines.map((line, index) => {
            const lineNum = index + 1;
            const isActive = activeLine === lineNum;
            const isRelated = !isActive && relatedLines.includes(lineNum);

            return (
              <div
                key={lineNum}
                data-line={lineNum}
                className={`code-line ${isActive ? 'highlighted' : ''} ${isRelated ? 'related' : ''}`}
              >
                <span className="line-number">{lineNum}</span>
                <pre className="line-code">
                  <code
                    className={`language-${getPrismLanguage(language)}`}
                    dangerouslySetInnerHTML={{
                      __html: Prism.highlight(
                        line.code,
                        Prism.languages[getPrismLanguage(language)],
                        getPrismLanguage(language)
                      )
                    }}
                  />
                </pre>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default CodePanel;
