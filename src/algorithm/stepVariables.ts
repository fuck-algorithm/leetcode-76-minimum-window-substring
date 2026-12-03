import { AlgorithmStep } from './minWindowSteps';

export interface StepVariable {
  name: string;
  value: string | number;
}

/** Return only the variables that explain the current semantic operation. */
export function selectStepVariables(step: AlgorithmStep): StepVariable[] {
  const { variables, type, currentChar, delta, candidate, result } = step;
  const source = variables.source;
  const frequency = delta ? `${delta.after}/${delta.required}` : undefined;

  switch (type) {
    case 'init':
      return [
        { name: 't（目标）', value: `“${variables.needStr}”` },
        { name: '已满足的字符种类', value: `${variables.valid}/${step.need.size}` },
        { name: '当前子串', value: '空' },
      ];
    case 'read':
      return [
        { name: '正在看', value: `s[${step.currentIndex}] = “${currentChar ?? '—'}”` },
        { name: '窗口', value: `[${step.left}, ${step.right}) = “${source.slice(step.left, step.right)}”` },
        { name: '目标', value: step.need.has(currentChar ?? '') ? `${currentChar} 需要 ${step.need.get(currentChar ?? '')} 个` : `${currentChar} 不在 t 中` },
      ];
    case 'advance':
    case 'skip':
      return [
        { name: '刚处理', value: `s[${step.currentIndex}] = “${currentChar ?? '—'}”` },
        { name: '下一步读', value: `s[${step.right}]` },
        { name: '窗口', value: `[${step.left}, ${step.right}) = “${source.slice(step.left, step.right)}”` },
      ];
    case 'expand':
    case 'match':
      return [
        { name: '窗口', value: `[${step.left}, ${step.right}) = “${source.slice(step.left, step.right)}”` },
        { name: `${currentChar ?? '字符'} 计数`, value: frequency ?? variables.windowStr },
        { name: '需求', value: `${delta?.required ?? 0} 个` },
        { name: '已满足的字符种类', value: `${variables.valid}/${step.need.size}` },
      ];
    case 'compare':
      return [
        { name: '候选窗口', value: `“${candidate?.text ?? ''}” · ${candidate?.length ?? '—'} 格` },
        { name: '历史最短', value: step.previousBest ? `${source.slice(step.previousBest.start, step.previousBest.start + step.previousBest.length)} · ${step.previousBest.length} 格` : '还没有答案' },
        { name: '判断', value: step.isNewBest ? '比历史答案短，保存' : '没有更短，不保存' },
        { name: '接下来', value: '移除最左字符，尝试收窄' },
      ];
    case 'found':
      return [
        { name: '保存答案', value: `“${candidate?.text ?? ''}” · ${candidate?.length ?? '—'} 格` },
        { name: '新的起点', value: candidate?.start ?? '—' },
        { name: '新的最短长度', value: String(variables.minLen) },
        { name: '接下来', value: '移除最左字符，尝试收窄' },
      ];
    case 'move-left':
    case 'shrink':
    case 'invalidate': {
      const count = step.window.get(currentChar ?? '') ?? 0;
      const required = step.need.get(currentChar ?? '');
      const after = type === 'move-left' ? count - 1 : count;
      const willBreak = required !== undefined && after < required;
      return [
        { name: '移出字符', value: `“${currentChar ?? '—'}”` },
        { name: type === 'move-left' ? '移出前 → 后' : '当前计数', value: required === undefined ? '无关字符' : type === 'move-left' ? `${count} → ${after} / ${required}` : `${count}/${required}` },
        { name: '覆盖结果', value: willBreak ? '将失效，停止收缩' : '仍满足，可继续收缩' },
        { name: '窗口', value: `[${step.left}, ${step.right})` },
      ];
    }
    case 'complete':
      return [
        { name: '最终答案', value: result ? `“${result}”` : '不存在' },
        { name: '起点', value: variables.start < 0 ? '—' : variables.start },
        { name: '长度', value: String(variables.minLen) },
        { name: '原因', value: result ? '所有更短候选都已检查' : `valid 未达到 ${step.need.size}` },
      ];
    default:
      return [
        { name: 'left', value: variables.left },
        { name: 'right', value: variables.right },
        { name: 'valid', value: variables.valid },
        { name: 'minLen', value: String(variables.minLen) },
      ];
  }
}
