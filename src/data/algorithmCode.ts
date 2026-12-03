export type CodeLanguage = 'java' | 'javascript' | 'python' | 'golang';

export interface CodeLine {
  lineNumber: number;
  code: string;
  // 该行对应的步骤类型
  stepTypes?: string[];
}

export interface AlgorithmCode {
  language: CodeLanguage;
  displayName: string;
  code: string;
  lines: CodeLine[];
  // 步骤类型到"当前执行行"的映射（单行，用于 Debug 高亮）
  stepToActiveLine: Record<string, number>;
  // 步骤类型到"相关代码行区间"的映射（多行，用于淡色提示）
  stepToRelatedLines: Record<string, number[]>;
}

const javascriptCode = `function minWindow(s, t) {
    const need = new Map();
    const window = new Map();
    
    // 统计t中每个字符的频次
    for (const c of t) {
        need.set(c, (need.get(c) || 0) + 1);
    }
    
    let left = 0, right = 0;
    let valid = 0;
    let start = -1, minLen = Infinity;
    
    while (right < s.length) {
        // 扩张窗口：右指针右移
        const c = s[right];
        right++;
        
        // 更新窗口数据
        if (need.has(c)) {
            window.set(c, (window.get(c) || 0) + 1);
            if (window.get(c) === need.get(c)) {
                valid++;
            }
        }
        
        // 收缩窗口
        while (valid === need.size) {
            // 更新最小覆盖子串
            if (right - left < minLen) {
                start = left;
                minLen = right - left;
            }
            
            // 左指针右移
            const d = s[left];
            left++;
            
            if (need.has(d)) {
                if (window.get(d) === need.get(d)) {
                    valid--;
                }
                window.set(d, window.get(d) - 1);
            }
        }
    }
    
    return minLen === Infinity ? "" : s.substring(start, start + minLen);
}`;

const pythonCode = `def minWindow(s: str, t: str) -> str:
    from collections import defaultdict
    
    need = defaultdict(int)
    window = defaultdict(int)
    
    # 统计t中每个字符的频次
    for c in t:
        need[c] += 1
    
    left, right = 0, 0
    valid = 0
    start, min_len = -1, float('inf')
    
    while right < len(s):
        # 扩张窗口：右指针右移
        c = s[right]
        right += 1
        
        # 更新窗口数据
        if c in need:
            window[c] += 1
            if window[c] == need[c]:
                valid += 1
        
        # 收缩窗口
        while valid == len(need):
            # 更新最小覆盖子串
            if right - left < min_len:
                start = left
                min_len = right - left
            
            # 左指针右移
            d = s[left]
            left += 1
            
            if d in need:
                if window[d] == need[d]:
                    valid -= 1
                window[d] -= 1
    
    return "" if min_len == float('inf') else s[start:start + min_len]`;

const javaCode = `public String minWindow(String s, String t) {
    Map<Character, Integer> need = new HashMap<>();
    Map<Character, Integer> window = new HashMap<>();
    
    // 统计t中每个字符的频次
    for (char c : t.toCharArray()) {
        need.put(c, need.getOrDefault(c, 0) + 1);
    }
    
    int left = 0, right = 0;
    int valid = 0;
    int start = -1, minLen = Integer.MAX_VALUE;
    
    while (right < s.length()) {
        // 扩张窗口：右指针右移
        char c = s.charAt(right);
        right++;
        
        // 更新窗口数据
        if (need.containsKey(c)) {
            window.put(c, window.getOrDefault(c, 0) + 1);
            if (window.get(c).equals(need.get(c))) {
                valid++;
            }
        }
        
        // 收缩窗口
        while (valid == need.size()) {
            // 更新最小覆盖子串
            if (right - left < minLen) {
                start = left;
                minLen = right - left;
            }
            
            // 左指针右移
            char d = s.charAt(left);
            left++;
            
            if (need.containsKey(d)) {
                if (window.get(d).equals(need.get(d))) {
                    valid--;
                }
                window.put(d, window.get(d) - 1);
            }
        }
    }
    
    return minLen == Integer.MAX_VALUE ? "" : s.substring(start, start + minLen);
}`;

const golangCode = `func minWindow(s string, t string) string {
    need := make(map[byte]int)
    window := make(map[byte]int)
    
    // 统计t中每个字符的频次
    for i := 0; i < len(t); i++ {
        need[t[i]]++
    }
    
    left, right := 0, 0
    valid := 0
    start, minLen := -1, len(s)+1
    
    for right < len(s) {
        // 扩张窗口：右指针右移
        c := s[right]
        right++
        
        // 更新窗口数据
        if _, ok := need[c]; ok {
            window[c]++
            if window[c] == need[c] {
                valid++
            }
        }
        
        // 收缩窗口
        for valid == len(need) {
            // 更新最小覆盖子串
            if right-left < minLen {
                start = left
                minLen = right - left
            }
            
            // 左指针右移
            d := s[left]
            left++
            
            if _, ok := need[d]; ok {
                if window[d] == need[d] {
                    valid--
                }
                window[d]--
            }
        }
    }
    
    if minLen == len(s)+1 {
        return ""
    }
    return s[start : start+minLen]
}`;

// 步骤类型到"当前执行行"（单行）的映射 —— Debug 高亮这一行
// 行号已逐一对照源码字符串逐行核对（语义核心行），与源码实际内容一致。
// active 行 = 该步骤真正的语义核心行（已按源码逐行核对）
const jsStepToActiveLine: Record<string, number> = {
  init: 7,          // need.set(c, ...)
  read: 16,         // const c = s[right]
  advance: 17,      // right++
  skip: 20,          // if (need.has(c))
  expand: 21,        // window.set(c, ...)
  match: 23,         // valid++
  compare: 30,        // if (right - left < minLen)
  found: 31,          // start = left
  'move-left': 37,   // left++
  shrink: 43,         // window.set(d, ...)
  invalidate: 41,    // valid--
  complete: 48,      // return s.substring(...)
};

const pyStepToActiveLine: Record<string, number> = {
  init: 9,        // need[c] += 1
  read: 17,         // c = s[right]
  advance: 18,      // right += 1
  skip: 21,         // if c in need
  expand: 22,       // window[c] += 1
  match: 24,        // valid += 1
  compare: 29,      // if right - left < min_len
  found: 30,        // start = left
  'move-left': 35,  // left += 1
  shrink: 40,       // window[d] -= 1
  invalidate: 39,   // valid -= 1
  complete: 42,   // return s[start:start + min_len]
};

const javaStepToActiveLine: Record<string, number> = {
  init: 7,        // need.put(c, ...)
  read: 16,         // char c = s.charAt(right)
  advance: 17,      // right++
  skip: 20,          // if (need.containsKey(c))
  expand: 21,        // window.put(c, ...)
  match: 23,         // valid++
  compare: 30,        // if (right - left < minLen)
  found: 31,          // start = left
  'move-left': 37,  // left++
  shrink: 43,       // window.put(d, ...)
  invalidate: 41,  // valid--
  complete: 48,   // return s.substring(...)
};

const goStepToActiveLine: Record<string, number> = {
  init: 7,        // need[t[i]]++
  read: 16,         // c := s[right]
  advance: 17,      // right++
  skip: 20,         // if _, ok := need[c]; ok
  expand: 21,       // window[c]++
  match: 23,        // valid++
  compare: 30,      // if right-left < minLen
  found: 31,        // start = left
  'move-left': 37, // left++
  shrink: 43,       // window[d]--
  invalidate: 41,  // valid--
  complete: 51,   // return s[start : start+minLen]
};

// 步骤类型到"相关代码行区间"的映射 —— 淡色提示整段（保留原多行映射）
const jsStepToRelatedLines: Record<string, number[]> = {
  init: [2, 3, 5, 6, 7, 8, 10, 11, 12],
  read: [14, 16, 17],
  advance: [16, 17],
  skip: [20, 40],
  expand: [40, 41],
  match: [42, 43],
  compare: [48, 50, 51, 52],
  found: [50, 51, 52],
  'move-left': [55, 56, 57],
  shrink: [59, 60, 61, 63],
  invalidate: [60, 61, 63],
  complete: [46, 48],
};

const pyStepToRelatedLines: Record<string, number[]> = {
  init: [4, 5, 8, 9, 11, 12, 13],
  read: [15, 17, 18],
  advance: [17, 18],
  skip: [21, 22, 23, 24],
  expand: [21, 22, 23],
  match: [23, 24],
  compare: [27, 29, 30, 31],
  found: [29, 30, 31],
  'move-left': [34, 35],
  shrink: [37, 38, 39, 40],
  invalidate: [38, 39, 40],
  complete: [42],
};

const javaStepToRelatedLines: Record<string, number[]> = {
  init: [2, 3, 6, 7, 10, 11, 12],
  read: [14, 16, 17],
  advance: [16, 17],
  skip: [20, 40],
  expand: [40, 41],
  match: [42, 43],
  compare: [28, 30, 31, 32],
  found: [30, 31, 32],
  'move-left': [36, 37],
  shrink: [39, 40, 41, 43],
  invalidate: [40, 41, 43],
  complete: [46, 48],
};

const goStepToRelatedLines: Record<string, number[]> = {
  init: [2, 3, 6, 7, 10, 11, 12],
  read: [14, 16, 17],
  advance: [16, 17],
  skip: [20, 28],
  expand: [20, 21, 22, 23],
  match: [23, 24, 25, 26],
  compare: [28, 30, 31, 32],
  found: [30, 31, 32],
  'move-left': [39, 40],
  shrink: [42, 43, 44, 46],
  invalidate: [43, 44, 46],
  complete: [48, 49, 51],
};

const parseCodeLines = (code: string): CodeLine[] => {
  return code.split('\n').map((line, index) => ({
    lineNumber: index + 1,
    code: line,
  }));
};

export const algorithmCodes: Record<CodeLanguage, AlgorithmCode> = {
  javascript: {
    language: 'javascript',
    displayName: 'JavaScript',
    code: javascriptCode,
    lines: parseCodeLines(javascriptCode),
    stepToActiveLine: jsStepToActiveLine,
    stepToRelatedLines: jsStepToRelatedLines,
  },
  python: {
    language: 'python',
    displayName: 'Python',
    code: pythonCode,
    lines: parseCodeLines(pythonCode),
    stepToActiveLine: pyStepToActiveLine,
    stepToRelatedLines: pyStepToRelatedLines,
  },
  java: {
    language: 'java',
    displayName: 'Java',
    code: javaCode,
    lines: parseCodeLines(javaCode),
    stepToActiveLine: javaStepToActiveLine,
    stepToRelatedLines: javaStepToRelatedLines,
  },
  golang: {
    language: 'golang',
    displayName: 'Go',
    code: golangCode,
    lines: parseCodeLines(golangCode),
    stepToActiveLine: goStepToActiveLine,
    stepToRelatedLines: goStepToRelatedLines,
  },
};

export const languageOptions: { value: CodeLanguage; label: string }[] = [
  { value: 'java', label: 'Java' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'python', label: 'Python' },
  { value: 'golang', label: 'Go' },
];
