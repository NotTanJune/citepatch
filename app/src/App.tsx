import React, { useReducer, useEffect, useRef } from 'react';
import { runReducer, initialRunState, StageId, StageInfo } from './hooks/useRunStream';
import { LtaHeader } from './components/LtaHeader';
import { InterchangeStrip } from './components/InterchangeStrip';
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
    const match = firstLine.match(/a\/(.+?)\s+b\/(.+)/);
    const filePath = match ? match[2] : firstLine.trim() || 'patch.diff';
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
                dispatch({ type: 'STAGE_UPDATE', stage, status: mapBackendStatus(payload.status) });
              }
              break;
            }
            case 'understand.ready': {
              const d = payload.data || payload;
              dispatch({
                type: 'UNDERSTAND_READY',
                data: {
                  siteName: d.productName || d.siteName,
                  summary: d.oneLiner || d.whatItDoes || d.summary,
                },
              });
              break;
            }
            case 'scoreboard.row': {
              const r = payload.row || payload;
              dispatch({
                type: 'SCOREBOARD_ROW',
                row: {
                  query: r.question || r.query || '',
                  category: r.targetCited ? 'Cited' : r.mentionedWithoutLink ? 'Mentioned' : 'Uncited',
                  matched: Boolean(r.targetCited ?? r.matched),
                  citationCount: Array.isArray(r.citations) ? r.citations.length : (r.citationCount || 0),
                  snippet: r.answer || r.snippet,
                },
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
              break;
            }
            case 'baseline.row': {
              const d = payload.data || payload.item || {};
              dispatch({
                type: 'BASELINE_ROW',
                metrics: payload.score !== undefined
                  ? { score: payload.score, total: payload.total ?? 10 }
                  : undefined,
                item: {
                  question: d.question,
                  passed: Boolean(d.correct ?? d.passed),
                  reason: d.reason || d.geminiAnswer || d.evidence || '',
                },
              });
              break;
            }
            case 'patch.ready': {
              const files = Array.isArray(payload.files)
                ? payload.files
                : parseUnifiedDiff(payload.diff || '');
              dispatch({ type: 'PATCH_READY', files });
              break;
            }
            case 'preview.ready':
              dispatch({ type: 'PREVIEW_READY' });
              break;
            case 'after.row': {
              const d = payload.data || payload.item || {};
              dispatch({
                type: 'AFTER_ROW',
                metrics: payload.score !== undefined
                  ? { score: payload.score, total: payload.total ?? 10 }
                  : undefined,
                item: {
                  question: d.question,
                  passed: Boolean(d.correct ?? d.passed),
                  reason: d.reason || d.geminiAnswer || d.evidence || '',
                },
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

      {state.error && (
        <div className="max-w-7xl w-full mx-auto px-4 md:px-6 pt-4">
          <div role="alert" className="bg-red-50 border border-red-200 text-[#B5260E] rounded-lg px-4 py-2.5 text-xs font-medium break-words">
            Run error: {state.error}
          </div>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 pb-[max(1rem,env(safe-area-inset-bottom))] grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6 items-stretch" data-region="interchange-workspace">
        <ScoreboardPane
          understandData={state.understandData}
          scoreboardRows={state.scoreboardRows}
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
