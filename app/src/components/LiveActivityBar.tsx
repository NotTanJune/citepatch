import React, { useEffect, useState } from 'react';
import { ActivityLogEntry, STAGES, StageId } from '../hooks/useRunStream';
import { CapPill } from './CapPill';
import { Activity, AlertCircle, CheckCircle2, ChevronDown, Loader2, Terminal } from 'lucide-react';

export const STAGE_FILLER_MESSAGES: Record<StageId, string[]> = {
  understand: [
    'Fetching homepage HTML, metadata, and internal navigation links...',
    'Checking sitemap.xml, robots.txt, and existing llms.txt coverage...',
    'Extracting core product claims, features, and target buyer personas...',
    'Inspecting existing JSON-LD structured data and semantic markup...',
    'Mapping missing topic clusters buyers ask AI assistants about...',
    'Synthesizing grounded site profile with Gemini...',
    'Cross-checking crawled page content for verifiable product facts...',
    'Preparing site understanding payload for buyer query generation...',
  ],
  scoreboard: [
    'Generating 20 unbranded buyer discovery queries...',
    'Querying Gemini with realistic buyer intent prompts...',
    'Tracking domain citation frequency and source rankings...',
    'Scanning competing domains cited in AI responses...',
    'Measuring cited vs unrouted coverage across buyer topics...',
    'Streaming live scoreboard rows as each query completes...',
  ],
  freeze10: [
    'Selecting 10 high-signal buyer questions from scoreboard gaps...',
    'Deriving factual expected answers strictly from crawled site truth...',
    'Computing SHA-256 tamper-proof lock hash for the frozen test set...',
    'Locking benchmark questions before any patch is authored...',
  ],
  baseline: [
    'Loading live target site URLs into Gemini URL Context...',
    'Grading Side A baseline answers against frozen ground truth...',
    'Recording citation evidence and missing-fact reasons per question...',
    'Computing pre-patch baseline pass score...',
  ],
  patchDiff: [
    'Drafting citation-ready guide pages for missing topic clusters...',
    'Injecting JSON-LD SoftwareApplication and FAQPage schema into index.html...',
    'Authoring machine-readable llms.txt capability index...',
    'Updating sitemap.xml with newly generated guide routes...',
    'Generating unified multi-file git diff in isolated sandbox...',
    'Publishing patched preview bundle for URL Context verification...',
  ],
  afterProof: [
    'Loading patched preview URLs into Gemini URL Context...',
    'Re-running the exact same 10 locked benchmark questions...',
    'Grading Side B patched answers against frozen expected facts...',
    'Measuring Side A baseline vs Side B patched citation lift...',
  ],
};

function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface LiveActivityBarProps {
  status: 'idle' | 'running' | 'completed' | 'error';
  currentStage: StageId;
  startedAt: number | null;
  activityLog: ActivityLogEntry[];
  error: string | null;
}

export const LiveActivityBar: React.FC<LiveActivityBarProps> = ({
  status,
  currentStage,
  startedAt,
  activityLog,
  error,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [fillerIdx, setFillerIdx] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);

  // Reset filler index when stage changes
  useEffect(() => {
    setFillerIdx(0);
  }, [currentStage]);

  // Loop stage-specific filler phrases while running so user always sees active progress
  useEffect(() => {
    if (status !== 'running') return;
    const phrases = STAGE_FILLER_MESSAGES[currentStage] || STAGE_FILLER_MESSAGES.understand;
    const interval = setInterval(() => {
      setFillerIdx((prev) => (prev + 1) % phrases.length);
    }, 3500);
    return () => clearInterval(interval);
  }, [status, currentStage]);

  // Live elapsed timer while running
  useEffect(() => {
    if (status !== 'running' || !startedAt) return;
    setElapsedMs(Date.now() - startedAt);
    const timer = setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 1000);
    return () => clearInterval(timer);
  }, [status, startedAt]);

  if (status === 'idle' && activityLog.length === 0) {
    return null;
  }

  const stageInfo = STAGES.find((s) => s.id === currentStage) || STAGES[0];
  const phrases = STAGE_FILLER_MESSAGES[currentStage] || STAGE_FILLER_MESSAGES.understand;
  const activeFiller = phrases[fillerIdx % phrases.length];
  const latestEvent = activityLog[activityLog.length - 1];

  const isError = status === 'error';
  const isDone = status === 'completed';

  return (
    <section
      aria-label="Live pipeline activity monitor"
      className="max-w-7xl w-full mx-auto px-4 md:px-6 pt-4"
    >
      <div
        className={`rounded-xl border overflow-hidden shadow-xs transition-colors ${
          isError
            ? 'bg-red-50/90 border-red-200'
            : isDone
              ? 'bg-emerald-50/60 border-emerald-200'
              : 'bg-[#FFFFFF] border-[#DCE1E9]'
        }`}
      >
        <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {isError ? (
              <AlertCircle className="w-4 h-4 text-[#D42E12] shrink-0" aria-hidden />
            ) : isDone ? (
              <CheckCircle2 className="w-4 h-4 text-[#009645] shrink-0" aria-hidden />
            ) : (
              <Loader2 className="w-4 h-4 text-[#005EC4] animate-spin shrink-0" aria-hidden />
            )}
            <CapPill line={stageInfo.line} code={stageInfo.code} label={stageInfo.name} />
            <div className="min-w-0 flex-1">
              <p
                key={status === 'running' ? `${currentStage}-${fillerIdx}-${latestEvent?.id || ''}` : latestEvent?.id}
                className={`text-xs font-medium truncate animate-row-in ${
                  isError ? 'text-[#B5260E]' : 'text-[#181D24]'
                }`}
              >
                {isError
                  ? error || latestEvent?.message || 'Pipeline failed.'
                  : isDone
                    ? latestEvent?.message || 'Audit and patch verification completed.'
                    : activeFiller}
              </p>
              {status === 'running' && latestEvent && (
                <p className="text-[11px] text-[#64748B] font-mono-chivo truncate">
                  Last event [{latestEvent.time}]: {latestEvent.message}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {startedAt && (
              <span className="text-[11px] font-mono-chivo tabular-nums px-2 py-0.5 rounded bg-[#F1F4F8] text-[#4A5568] border border-[#DCE1E9]">
                {formatElapsed(elapsedMs)}
              </span>
            )}
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#F1F4F8] hover:bg-[#E2E8F0] text-[#181D24] border border-[#DCE1E9] transition-colors cursor-pointer"
            >
              <Terminal className="w-3.5 h-3.5 text-[#4A5568]" aria-hidden />
              <span>Live Log ({activityLog.length})</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#4A5568] transition-transform ${expanded ? 'rotate-180' : ''}`}
                aria-hidden
              />
            </button>
          </div>
        </div>

        {(expanded || isError) && (
          <div className="border-t border-[#DCE1E9] bg-[#181D24] text-zinc-200 px-4 py-3 max-h-48 overflow-y-auto font-mono-chivo text-[11px] space-y-1">
            {activityLog.length === 0 ? (
              <div className="text-zinc-500 flex items-center gap-2">
                <Activity className="w-3.5 h-3.5" aria-hidden />
                <span>Waiting for server events...</span>
              </div>
            ) : (
              activityLog.map((entry) => {
                const st = STAGES.find((s) => s.id === entry.stage);
                return (
                  <div key={entry.id} className="flex items-start gap-2 leading-relaxed animate-row-in">
                    <span className="text-zinc-500 shrink-0 tabular-nums">{entry.time}</span>
                    <span className="text-[#7FB2EE] shrink-0 font-bold w-8">[{st?.code || 'LOG'}]</span>
                    <span
                      className={
                        entry.kind === 'error'
                          ? 'text-[#FFB4A6] font-semibold'
                          : entry.kind === 'done'
                            ? 'text-[#8BE3B0]'
                            : 'text-zinc-200'
                      }
                    >
                      {entry.message}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </section>
  );
};
