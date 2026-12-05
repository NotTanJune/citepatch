import React, { useReducer, useEffect, useRef } from 'react';
import { runReducer, initialRunState, StageId, StageInfo } from './hooks/useRunStream';
import { LtaHeader } from './components/LtaHeader';
import { InterchangeStrip } from './components/InterchangeStrip';
import { LiveActivityBar } from './components/LiveActivityBar';
import { ScoreboardPane } from './components/ScoreboardPane';
import { ProofAndDiffPane } from './components/ProofAndDiffPane';

function mapBackendStage(stage: string): StageId | null {
  switch (stage) {
    case 'crawl':
    case 'understand':
      return 'understand';
    case 'scoreboard':
      return 'scoreboard';
    case 'freeze':
    case 'freeze10':
      return 'freeze10';
    case 'baseline':
      return 'baseline';
    case 'patch':
    case 'preview':
    case 'patchDiff':
      return 'patchDiff';
    case 'after':
    case 'afterProof':
      return 'afterProof';
    default:
      return null;
  }
}

function mapBackendStatus(status: string): StageInfo['status'] {
  if (status === 'running' || status === 'active') return 'active';
  if (status === 'done' || status === 'completed') return 'completed';
  if (status === 'error') return 'error';
  return 'pending';
}

function parseUnifiedDiff(diffText: string): Array<{ path: string; status: 'added' | 'modified'; diff: string }> {
  if (!diffText || !diffText.trim()) return [];
  const sections = diffText.split(/^diff --git /m).filter((s) => s.trim());
  if (sections.length === 0) {
    return [{ path: 'patch.diff', status: 'modified', diff: diffText }];
  }
  return sections.map((section) => {
    const firstLine = section.split('\n')[0] || '';
    const match = firstLine.match(/(?:^|\s)(?:a|b|aa|ab|bb)\/(.+?)\s+(?:a|b|aa|ab|bb)\/(.+?)\s*$/);
    const filePath = (match ? match[2] : firstLine.trim().split(/\s+/).pop() || 'patch.diff')
      .replace(/^(?:aa|ab|bb|a|b)\//, '');
    const isAdded = section.includes('new file mode');
    return {
      path: filePath,
      status: isAdded ? 'added' : 'modified',
      diff: `diff --git ${section}`.trimEnd(),
    };
  });
}

export function App() {
  const [state, dispatch] = useReducer(runReducer, initialRunState);
  const [apiKey, setApiKey] = React.useState<string>(() => sessionStorage.getItem('gemini_api_key') || '');
  const [starting, setStarting] = React.useState(false);
  const eventSourceRef = useRef<EventSource | null>(null);
  const streamDoneRef = useRef(false);

  useEffect(() => {
    return () => {
      eventSourceRef.current?.close();
    };
  }, []);

  useEffect(() => {
    if (apiKey) {
      sessionStorage.setItem('gemini_api_key', apiKey);
    } else {
      sessionStorage.removeItem('gemini_api_key');
    }
  }, [apiKey]);

  const handleStartRun = async () => {
    if (!state.url.trim() || starting) return;

    setStarting(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (apiKey) {
        headers['x-gemini-api-key'] = apiKey;
      }

      const res = await fetch('/api/runs', {
        method: 'POST',
        headers,
        body: JSON.stringify({ url: state.url }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to start run');
      }

      const runId = data.runId;
      dispatch({ type: 'START_RUN', runId, url: state.url });

      eventSourceRef.current?.close();
      streamDoneRef.current = false;
      const eventSource = new EventSource(`/api/runs/${runId}/events`);
      eventSourceRef.current = eventSource;

      eventSource.onmessage = (e: MessageEvent) => {
        try {
          const payload = JSON.parse(e.data);
          switch (payload.type) {
            case 'stage.update': {
              const stage = mapBackendStage(payload.stage);
              if (stage) {
                dispatch({
                  type: 'STAGE_UPDATE',
                  stage,
                  status: mapBackendStatus(payload.status),
                  message: payload.message,
                });
              }
              break;
            }
            case 'understand.ready': {
              const d = payload.data || payload;
              const siteName = d.productName || d.siteName || 'target site';
              dispatch({
                type: 'UNDERSTAND_READY',
                data: {
                  siteName,
                  summary: d.oneLiner || d.whatItDoes || d.summary,
                },
              });
              dispatch({
                type: 'ACTIVITY_LOG',
                stage: 'understand',
                message: `Parsed site profile for ${siteName}`,
                kind: 'done',
              });
              break;
            }
            case 'scoreboard.row': {
              const r = payload.row || payload;
              const query = r.question || r.query || '';
              const matched = Boolean(r.targetCited ?? r.matched);
              dispatch({
                type: 'SCOREBOARD_ROW',
                row: {
                  query,
                  category: r.targetCited ? 'Cited' : r.mentionedWithoutLink ? 'Mentioned' : 'Uncited',
                  matched,
                  citationCount: Array.isArray(r.citations) ? r.citations.length : (r.citationCount || 0),
                  snippet: r.answer || r.snippet,
                },
              });
              dispatch({
                type: 'ACTIVITY_LOG',
                stage: 'scoreboard',
                message: `Scoreboard ${payload.completed ?? ''}/${payload.total ?? 20}: ${matched ? 'CITED' : 'MISS'} on "${query.slice(0, 60)}"`,
              });
              break;
            }
            case 'tests.frozen': {
              const rawTests = payload.data?.questions || payload.data?.tests || payload.tests || [];
              dispatch({
                type: 'TESTS_FROZEN',
                tests: rawTests.map((t: any) => ({
                  question: t.question || t.query || '',
                  expectedAnswer: t.expectedAnswer || t.expectedFact || '',
                  passed: false,
                })),
              });
              const hashPrefix = payload.data?.sha256 ? ` (sha256: ${String(payload.data.sha256).slice(0, 8)})` : '';
              dispatch({
                type: 'ACTIVITY_LOG',
                stage: 'freeze10',
                message: `Locked ${rawTests.length} benchmark questions${hashPrefix}`,
                kind: 'done',
              });
              break;
            }
            case 'baseline.row': {
              const d = payload.data || payload.item || {};
              const passed = Boolean(d.correct ?? d.passed);
              dispatch({
                type: 'BASELINE_ROW',
                metrics: payload.score !== undefined
                  ? { score: payload.score, total: payload.total ?? 10 }
                  : undefined,
                item: {
                  question: d.question,
                  passed,
                  reason: d.reason || d.geminiAnswer || d.evidence || '',
                },
              });
              dispatch({
                type: 'ACTIVITY_LOG',
                stage: 'baseline',
                message: `Baseline [${d.questionId || 'Q'}]: ${passed ? 'PASS' : 'FAIL'} (${(d.question || '').slice(0, 55)})`,
              });
              break;
            }
            case 'patch.ready': {
              const files = Array.isArray(payload.files)
                ? payload.files
                : parseUnifiedDiff(payload.diff || '');
              dispatch({ type: 'PATCH_READY', files });
              dispatch({
                type: 'ACTIVITY_LOG',
                stage: 'patchDiff',
                message: `Generated unified git diff across ${files.length} file${files.length === 1 ? '' : 's'}`,
                kind: 'done',
              });
              break;
            }
            case 'preview.ready':
              dispatch({ type: 'PREVIEW_READY' });
              dispatch({
                type: 'ACTIVITY_LOG',
                stage: 'patchDiff',
                message: `Patched preview live at ${payload.previewUrl || 'preview server'}`,
                kind: 'done',
              });
              break;
            case 'after.row': {
              const d = payload.data || payload.item || {};
              const passed = Boolean(d.correct ?? d.passed);
              dispatch({
                type: 'AFTER_ROW',
                metrics: payload.score !== undefined
                  ? { score: payload.score, total: payload.total ?? 10 }
                  : undefined,
                item: {
                  question: d.question,
                  passed,
                  reason: d.reason || d.geminiAnswer || d.evidence || '',
                },
              });
              dispatch({
                type: 'ACTIVITY_LOG',
                stage: 'afterProof',
                message: `After [${d.questionId || 'Q'}]: ${passed ? 'PASS' : 'FAIL'} (${(d.question || '').slice(0, 55)})`,
              });
              break;
            }
            case 'run.completed':
              streamDoneRef.current = true;
              dispatch({ type: 'RUN_COMPLETED' });
              eventSource.close();
              break;
            case 'run.error':
              streamDoneRef.current = true;
              dispatch({ type: 'RUN_ERROR', error: payload.error || 'Unknown run error' });
              eventSource.close();
              break;
          }
        } catch {}
      };

      eventSource.onerror = () => {
        eventSource.close();
        if (!streamDoneRef.current) {
          streamDoneRef.current = true;
          dispatch({
            type: 'RUN_ERROR',
            error: 'Lost connection to the run stream. Press Operate to start the run again.',
          });
        }
      };
    } catch (err: any) {
      dispatch({ type: 'RUN_ERROR', error: err.message });
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col font-sans text-[#181D24]">
      <LtaHeader
        url={state.url}
        onUrlChange={(url) => dispatch({ type: 'SET_URL', url })}
        onStartRun={handleStartRun}
        isRunning={starting || state.status === 'running'}
        runId={state.runId}
        apiKey={apiKey}
        onApiKeyChange={setApiKey}
      />

      <InterchangeStrip
        currentStage={state.currentStage}
        stages={state.stages}
        onSelectStage={(stage) => dispatch({ type: 'SET_STAGE', stage })}
      />

      <LiveActivityBar
        status={starting && state.status === 'idle' ? 'running' : state.status}
        currentStage={state.currentStage}
        startedAt={state.startedAt}
        activityLog={state.activityLog}
        error={state.error}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 pb-[max(1rem,env(safe-area-inset-bottom))] grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6 items-stretch" data-region="interchange-workspace">
        <ScoreboardPane
          understandData={state.understandData}
          scoreboardRows={state.scoreboardRows}
          isRunning={starting || state.status === 'running'}
          currentStage={state.currentStage}
          activityLog={state.activityLog}
        />
        <ProofAndDiffPane
          runId={state.runId}
          baselineMetrics={state.baselineMetrics}
          afterMetrics={state.afterMetrics}
          testsFrozen={state.testsFrozen}
          patchFiles={state.patchFiles}
        />
      </main>
    </div>
  );
}

export default App;
