import { AlgorithmStep } from './minWindowSteps';

export interface StepVariable {
  name: string;
  value: string | number;
}

/** Return only the variables that explain the current semantic operation. */
export function selectStepVariables(step: AlgorithmStep): StepVariable[] {
  const { variables, type, currentChar, delta, candidate, result } = step;
  const frequency = delta ? `${delta.after}/${delta.required}` : undefined;

  switch (type) {
    case 'init':
      return [
        { name: 'left', value: variables.left },
        { name: 'right', value: variables.right },
        { name: 'valid', value: variables.valid },
        { name: 'need', value: variables.needStr },
      ];
    case 'read':
    case 'advance':
    case 'skip':
      return [
        { name: 'left', value: variables.left },
        { name: 'right', value: variables.right },
        { name: 'currentChar', value: currentChar ?? '—' },
        { name: 'valid', value: variables.valid },
      ];
    case 'expand':
    case 'match':
      return [
        { name: 'currentChar', value: currentChar ?? '—' },
        { name: 'window[char]', value: frequency ?? variables.windowStr },
        { name: 'valid', value: variables.valid },
        { name: 'right', value: variables.right },
      ];
    case 'compare':
    case 'found':
      return [
        { name: 'candidate', value: candidate?.length ?? '—' },
        { name: 'minLen', value: String(variables.minLen) },
        { name: 'left', value: variables.left },
        { name: 'right', value: variables.right },
      ];
    case 'move-left':
    case 'shrink':
    case 'invalidate':
      return [
        { name: 'left', value: variables.left },
        { name: 'currentChar', value: currentChar ?? '—' },
        { name: 'window[char]', value: frequency ?? variables.windowStr },
        { name: 'valid', value: variables.valid },
      ];
    case 'complete':
      return [
        { name: 'result', value: result ?? '' },
        { name: 'start', value: variables.start },
        { name: 'minLen', value: String(variables.minLen) },
        { name: 'valid', value: variables.valid },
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
