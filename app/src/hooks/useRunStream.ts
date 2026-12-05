export type StageId = 'understand' | 'scoreboard' | 'freeze10' | 'baseline' | 'patchDiff' | 'afterProof';

export interface StageInfo {
  id: StageId;
  code: string;
  line: 'NS' | 'EW' | 'CC' | 'DT' | 'TE';
  name: string;
  status: 'pending' | 'active' | 'completed' | 'error';
}

export const STAGES: StageInfo[] = [
  { id: 'understand', code: 'UN', line: 'DT', name: 'Understand', status: 'pending' },
  { id: 'scoreboard', code: 'SB', line: 'NS', name: 'Scoreboard', status: 'pending' },
  { id: 'freeze10', code: 'F10', line: 'CC', name: 'Freeze 10', status: 'pending' },
  { id: 'baseline', code: 'BL', line: 'NS', name: 'Baseline', status: 'pending' },
  { id: 'patchDiff', code: 'PD', line: 'TE', name: 'Patch Diff', status: 'pending' },
  { id: 'afterProof', code: 'AP', line: 'EW', name: 'After Proof', status: 'pending' },
];

export interface ActivityLogEntry {
  id: string;
  time: string;
  stage: StageId;
  message: string;
  kind: 'event' | 'error' | 'done';
}

export interface RunState {
  runId: string | null;
  url: string;
  status: 'idle' | 'running' | 'completed' | 'error';
  currentStage: StageId;
  stages: Record<StageId, StageInfo['status']>;
  understandData: { summary?: string; siteName?: string } | null;
  scoreboardRows: Array<{ query: string; category: string; matched: boolean; citationCount: number; snippet?: string }>;
  testsFrozen: Array<{
    question: string;
    expectedAnswer: string;
    baselineReason?: string;
    baselinePassed?: boolean;
    afterReason?: string;
    afterPassed?: boolean;
    passed: boolean;
  }>;
  baselineMetrics: { score: number; total: number; evaluated: number; done: boolean; details?: string };
  patchFiles: Array<{ path: string; status: 'added' | 'modified'; diff: string }>;
  afterMetrics: { score: number; total: number; evaluated: number; done: boolean; details?: string };
  activityLog: ActivityLogEntry[];
  startedAt: number | null;
  error: string | null;
}

export type RunAction =
  | { type: 'SET_URL'; url: string }
  | { type: 'START_RUN'; runId: string; url: string }
  | { type: 'SET_STAGE'; stage: StageId }
  | { type: 'STAGE_UPDATE'; stage: StageId; status: StageInfo['status']; message?: string }
  | { type: 'UNDERSTAND_READY'; data: { summary?: string; siteName?: string } }
  | { type: 'SCOREBOARD_ROW'; row: { query: string; category: string; matched: boolean; citationCount: number; snippet?: string } }
  | {
      type: 'TESTS_FROZEN';
      tests: Array<{
        question: string;
        expectedAnswer: string;
        baselineReason?: string;
        baselinePassed?: boolean;
        afterReason?: string;
        afterPassed?: boolean;
        passed: boolean;
      }>;
    }
  | { type: 'BASELINE_ROW'; metrics?: { score: number; total: number; details?: string }; item?: { question?: string; passed?: boolean; reason?: string } }
  | { type: 'PATCH_READY'; files: Array<{ path: string; status: 'added' | 'modified'; diff: string }> }
  | { type: 'PREVIEW_READY' }
  | { type: 'AFTER_ROW'; metrics?: { score: number; total: number; details?: string }; item?: { question?: string; passed?: boolean; reason?: string } }
  | { type: 'ACTIVITY_LOG'; stage: StageId; message: string; kind?: ActivityLogEntry['kind'] }
  | { type: 'RUN_COMPLETED' }
  | { type: 'RUN_ERROR'; error: string }
  | { type: 'RESET' };

function makeLogEntry(stage: StageId, message: string, kind: ActivityLogEntry['kind'] = 'event'): ActivityLogEntry {
  const now = new Date();
  const time = now.toTimeString().slice(0, 8);
  return {
    id: `${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    time,
    stage,
    message,
    kind,
  };
}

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
  baselineMetrics: { score: 0, total: 0, evaluated: 0, done: false },
  patchFiles: [],
  afterMetrics: { score: 0, total: 0, evaluated: 0, done: false },
  activityLog: [],
  startedAt: null,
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
        startedAt: Date.now(),
        activityLog: [makeLogEntry('understand', `Started audit for ${action.url} (run ${action.runId})`)],
      };
    case 'SET_STAGE':
      return { ...state, currentStage: action.stage };
    case 'STAGE_UPDATE':
      return {
        ...state,
        stages: { ...state.stages, [action.stage]: action.status },
        currentStage: action.status === 'active' ? action.stage : state.currentStage,
        baselineMetrics:
          action.stage === 'baseline' && action.status === 'completed'
            ? { ...state.baselineMetrics, done: true }
            : state.baselineMetrics,
        afterMetrics:
          action.stage === 'afterProof' && action.status === 'completed'
            ? { ...state.afterMetrics, done: true }
            : state.afterMetrics,
        activityLog: action.message
          ? [...state.activityLog.slice(-99), makeLogEntry(action.stage, action.message, action.status === 'error' ? 'error' : action.status === 'completed' ? 'done' : 'event')]
          : state.activityLog,
      };
    case 'ACTIVITY_LOG':
      return {
        ...state,
        activityLog: [...state.activityLog.slice(-99), makeLogEntry(action.stage, action.message, action.kind || 'event')],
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
      const nextEvaluated = state.baselineMetrics.evaluated + 1;
      const nextScore = action.metrics
        ? action.metrics.score
        : state.baselineMetrics.score + (action.item?.passed ? 1 : 0);
      const nextTotal = action.metrics
        ? action.metrics.total
        : state.testsFrozen.length > 0
          ? state.testsFrozen.length
          : nextEvaluated;
      const isDone = nextTotal > 0 && nextEvaluated >= nextTotal;
      return {
        ...state,
        baselineMetrics: {
          score: nextScore,
          total: nextTotal,
          evaluated: nextEvaluated,
          done: state.baselineMetrics.done || isDone,
          details: action.metrics?.details,
        },
        testsFrozen: action.item?.question
          ? state.testsFrozen.map((t) =>
              t.question === action.item?.question
                ? {
                    ...t,
                    baselineReason: action.item.reason ?? t.baselineReason,
                    baselinePassed: action.item.passed ?? t.baselinePassed,
                  }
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
        baselineMetrics: { ...state.baselineMetrics, done: state.baselineMetrics.evaluated > 0 ? true : state.baselineMetrics.done },
        stages: { ...state.stages, baseline: 'completed', patchDiff: 'completed', afterProof: 'active' },
        currentStage: 'afterProof',
      };
    case 'PREVIEW_READY':
      return state;
    case 'AFTER_ROW': {
      const nextEvaluated = state.afterMetrics.evaluated + 1;
      const nextScore = action.metrics
        ? action.metrics.score
        : state.afterMetrics.score + (action.item?.passed ? 1 : 0);
      const nextTotal = action.metrics
        ? action.metrics.total
        : state.testsFrozen.length > 0
          ? state.testsFrozen.length
          : nextEvaluated;
      const isDone = nextTotal > 0 && nextEvaluated >= nextTotal;
      return {
        ...state,
        afterMetrics: {
          score: nextScore,
          total: nextTotal,
          evaluated: nextEvaluated,
          done: state.afterMetrics.done || isDone,
          details: action.metrics?.details,
        },
        testsFrozen: action.item?.question
          ? state.testsFrozen.map((t) =>
              t.question === action.item?.question
                ? {
                    ...t,
                    afterReason: action.item.reason ?? t.afterReason,
                    afterPassed: action.item.passed ?? t.afterPassed,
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
        baselineMetrics: { ...state.baselineMetrics, done: state.baselineMetrics.total > 0 || state.baselineMetrics.evaluated > 0 },
        afterMetrics: { ...state.afterMetrics, done: state.afterMetrics.total > 0 || state.afterMetrics.evaluated > 0 },
        stages: Object.keys(state.stages).reduce((acc, k) => ({ ...acc, [k]: 'completed' }), {} as RunState['stages']),
        activityLog: [...state.activityLog.slice(-99), makeLogEntry('afterProof', 'Audit and patch verification completed.', 'done')],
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
        activityLog: [...state.activityLog.slice(-99), makeLogEntry(state.currentStage, `Error: ${action.error}`, 'error')],
      };
    case 'RESET':
      return initialRunState;
    default:
      return state;
  }
}
