export type StageId = 'understand' | 'scoreboard' | 'freeze10' | 'baseline' | 'patchDiff' | 'afterProof';

export interface StageInfo {
  id: StageId;
  code: string;
  line: 'NS' | 'EW' | 'CC' | 'DT' | 'TE';
  name: string;
  status: 'pending' | 'active' | 'completed' | 'error';
}

export const STAGES: StageInfo[] = [
  { id: 'understand', code: 'JB1', line: 'DT', name: 'Understand', status: 'pending' },
  { id: 'scoreboard', code: 'NS2', line: 'NS', name: 'Scoreboard', status: 'pending' },
  { id: 'freeze10', code: 'CC3', line: 'CC', name: 'Freeze 10', status: 'pending' },
  { id: 'baseline', code: 'NS4', line: 'NS', name: 'Baseline', status: 'pending' },
  { id: 'patchDiff', code: 'TE5', line: 'TE', name: 'Patch Diff', status: 'pending' },
  { id: 'afterProof', code: 'EW6', line: 'EW', name: 'After Proof', status: 'pending' },
];

export interface RunState {
  runId: string | null;
  url: string;
  status: 'idle' | 'running' | 'completed' | 'error';
  currentStage: StageId;
  stages: Record<StageId, StageInfo['status']>;
  understandData: { summary?: string; siteName?: string } | null;
  scoreboardRows: Array<{ query: string; category: string; matched: boolean; citationCount: number; snippet?: string }>;
  testsFrozen: Array<{ question: string; expectedAnswer: string; baselineReason?: string; afterReason?: string; passed: boolean }>;
  baselineMetrics: { score: number; total: number; details?: string };
  patchFiles: Array<{ path: string; status: 'added' | 'modified'; diff: string }>;
  afterMetrics: { score: number; total: number; details?: string };
  error: string | null;
}

export type RunAction =
  | { type: 'SET_URL'; url: string }
  | { type: 'START_RUN'; runId: string; url: string }
  | { type: 'SET_STAGE'; stage: StageId }
  | { type: 'STAGE_UPDATE'; stage: StageId; status: StageInfo['status'] }
  | { type: 'UNDERSTAND_READY'; data: { summary?: string; siteName?: string } }
  | { type: 'SCOREBOARD_ROW'; row: { query: string; category: string; matched: boolean; citationCount: number; snippet?: string } }
  | { type: 'TESTS_FROZEN'; tests: Array<{ question: string; expectedAnswer: string; baselineReason?: string; afterReason?: string; passed: boolean }> }
  | { type: 'BASELINE_ROW'; metrics?: { score: number; total: number; details?: string }; item?: { question?: string; passed?: boolean; reason?: string } }
  | { type: 'PATCH_READY'; files: Array<{ path: string; status: 'added' | 'modified'; diff: string }> }
  | { type: 'PREVIEW_READY' }
  | { type: 'AFTER_ROW'; metrics?: { score: number; total: number; details?: string }; item?: { question?: string; passed?: boolean; reason?: string } }
  | { type: 'RUN_COMPLETED' }
  | { type: 'RUN_ERROR'; error: string }
  | { type: 'RESET' };

export const initialRunState: RunState = {
  runId: null,
  url: '',
  status: 'idle',
  currentStage: 'understand',
  stages: {
    understand: 'pending',
    scoreboard: 'pending',
    freeze10: 'pending',
    baseline: 'pending',
    patchDiff: 'pending',
    afterProof: 'pending',
  },
  understandData: null,
  scoreboardRows: [],
  testsFrozen: [],
  baselineMetrics: { score: 0, total: 0 },
  patchFiles: [],
  afterMetrics: { score: 0, total: 0 },
  error: null,
};

export function runReducer(state: RunState, action: RunAction): RunState {
  switch (action.type) {
    case 'SET_URL':
      return { ...state, url: action.url };
    case 'START_RUN':
      return {
        ...initialRunState,
        runId: action.runId,
        url: action.url,
        status: 'running',
        currentStage: 'understand',
        stages: { ...initialRunState.stages, understand: 'active' },
      };
    case 'SET_STAGE':
      return { ...state, currentStage: action.stage };
    case 'STAGE_UPDATE':
      return {
        ...state,
        stages: { ...state.stages, [action.stage]: action.status },
        currentStage: action.status === 'active' ? action.stage : state.currentStage,
      };
    case 'UNDERSTAND_READY':
      return {
        ...state,
        understandData: action.data,
        stages: { ...state.stages, understand: 'completed', scoreboard: 'active' },
        currentStage: 'scoreboard',
      };
    case 'SCOREBOARD_ROW':
      return {
        ...state,
        scoreboardRows: [...state.scoreboardRows, action.row],
      };
    case 'TESTS_FROZEN':
      return {
        ...state,
        testsFrozen: action.tests,
        stages: { ...state.stages, scoreboard: 'completed', freeze10: 'completed', baseline: 'active' },
        currentStage: 'baseline',
      };
    case 'BASELINE_ROW': {
      const nextScore = action.metrics
        ? action.metrics.score
        : state.baselineMetrics.score + (action.item?.passed ? 1 : 0);
      const nextTotal = action.metrics
        ? action.metrics.total
        : Math.max(state.testsFrozen.length, state.baselineMetrics.total + 1);
      return {
        ...state,
        baselineMetrics: { score: nextScore, total: nextTotal, details: action.metrics?.details },
        testsFrozen: action.item?.question
          ? state.testsFrozen.map((t) =>
              t.question === action.item?.question
                ? { ...t, baselineReason: action.item.reason ?? t.baselineReason }
                : t
            )
          : state.testsFrozen,
        stages: {
          ...state.stages,
          baseline: state.stages.baseline === 'pending' ? 'active' : state.stages.baseline,
        },
        currentStage: 'baseline',
      };
    }
    case 'PATCH_READY':
      return {
        ...state,
        patchFiles: action.files,
        stages: { ...state.stages, baseline: 'completed', patchDiff: 'completed', afterProof: 'active' },
        currentStage: 'afterProof',
      };
    case 'PREVIEW_READY':
      return state;
    case 'AFTER_ROW': {
      const nextScore = action.metrics
        ? action.metrics.score
        : state.afterMetrics.score + (action.item?.passed ? 1 : 0);
      const nextTotal = action.metrics
        ? action.metrics.total
        : Math.max(state.testsFrozen.length, state.afterMetrics.total + 1);
      return {
        ...state,
        afterMetrics: { score: nextScore, total: nextTotal, details: action.metrics?.details },
        testsFrozen: action.item?.question
          ? state.testsFrozen.map((t) =>
              t.question === action.item?.question
                ? {
                    ...t,
                    afterReason: action.item.reason ?? t.afterReason,
                    passed: action.item.passed ?? t.passed,
                  }
                : t
            )
          : state.testsFrozen,
        currentStage: 'afterProof',
      };
    }
    case 'RUN_COMPLETED':
      return {
        ...state,
        status: 'completed',
        stages: Object.keys(state.stages).reduce((acc, k) => ({ ...acc, [k]: 'completed' }), {} as RunState['stages']),
      };
    case 'RUN_ERROR':
      return {
        ...state,
        status: 'error',
        error: action.error,
        // A stage left spinning after a failure reads as still running.
        stages: Object.fromEntries(
          Object.entries(state.stages).map(([k, v]) => [k, v === 'active' ? 'error' : v])
        ) as RunState['stages'],
      };
    case 'RESET':
      return initialRunState;
    default:
      return state;
  }
}
