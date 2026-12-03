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
        { name: '目标需要', value: [...step.need.entries()].map(([char, count]) => `${char}×${count}`).join(' · ') },
        { name: '当前子串', value: '空' },
      ];
    case 'read':
      return [
        { name: '正在看', value: `第 ${Number(step.currentIndex) + 1} 个字符 “${currentChar ?? '—'}”` },
        { name: '当前子串', value: `“${source.slice(step.left, step.right) || '空'}”` },
        { name: '目标判断', value: step.need.has(currentChar ?? '') ? `需要 ${step.need.get(currentChar ?? '')} 个` : '不需要这个字符' },
      ];
    case 'advance':
    case 'skip':
      return [
        { name: '刚处理', value: `第 ${Number(step.currentIndex) + 1} 个字符 “${currentChar ?? '—'}”` },
        { name: '下一步读', value: source[step.right] ? `“${source[step.right]}”` : '没有了' },
        { name: '当前子串', value: `“${source.slice(step.left, step.right) || '空'}”` },
      ];
    case 'expand':
    case 'match':
      return [
        { name: '当前子串', value: `“${source.slice(step.left, step.right) || '空'}”` },
        { name: `${currentChar ?? '字符'}数量 / 需求`, value: frequency ? `${frequency}（已有 / 需要）` : variables.windowStr },
        { name: '目标数量', value: `${delta?.required ?? 0} 个` },
        { name: '已凑齐种类', value: `${variables.valid}/${step.need.size}` },
      ];
    case 'compare':
      return [
        { name: '正在比较', value: `“${candidate?.text ?? ''}” · ${candidate?.length ?? '—'} 个字符` },
        { name: '之前最短', value: step.previousBest ? `“${source.slice(step.previousBest.start, step.previousBest.start + step.previousBest.length)}” · ${step.previousBest.length} 个` : '还没有答案' },
        { name: '结果', value: step.isNewBest ? '更短，记下这段' : '不够短，保留旧答案' },
        { name: '接下来', value: '从左边移出一个字符，再试试' },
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
        { name: '当前子串', value: `“${source.slice(step.left, step.right) || '空'}”` },
        { name: '准备移出', value: `“${currentChar ?? '—'}”` },
        { name: type === 'move-left' ? '移出前 → 后' : '当前计数', value: required === undefined ? '不影响目标' : type === 'move-left' ? `${count} → ${after} 个 / 需要 ${required} 个` : `${count} / 需要 ${required} 个` },
        { name: '接下来', value: willBreak ? '目标会缺字符，停止缩短' : '仍满足，可以继续缩短' },
      ];
    }
    case 'complete':
      return [
        { name: '最短子串', value: result ? `“${result}”` : '没有找到' },
        { name: '起始位置', value: variables.start < 0 ? '—' : variables.start },
        { name: '字符个数', value: String(variables.minLen) },
        { name: '原因', value: result ? '已经检查过更短的可能' : `目标有 ${step.need.size} 类字符没有凑齐` },
      ];
    default:
      return [
        { name: '左边界', value: variables.left },
        { name: '右边界', value: variables.right },
        { name: '已凑齐种类', value: `${variables.valid}/${step.need.size}` },
        { name: '最短字符数', value: String(variables.minLen) },
      ];
  }
}
