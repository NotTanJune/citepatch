import React, { useEffect, useState } from 'react';
import { CapPill } from './CapPill';
import { STAGE_FILLER_MESSAGES } from './LiveActivityBar';
import { ActivityLogEntry, StageId } from '../hooks/useRunStream';
import { Search, ChevronDown, FileText, CheckCircle2, XCircle, Loader2 } from 'lucide-react';

interface ScoreboardPaneProps {
  understandData: { summary?: string; siteName?: string } | null;
  scoreboardRows: Array<{ query: string; category: string; matched: boolean; citationCount: number; snippet?: string }>;
  isRunning?: boolean;
  currentStage?: StageId;
  activityLog?: ActivityLogEntry[];
}

export const ScoreboardPane: React.FC<ScoreboardPaneProps> = ({
  understandData,
  scoreboardRows,
  isRunning = false,
  currentStage = 'understand',
  activityLog = [],
}) => {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [fillerIdx, setFillerIdx] = useState(0);
  const matchedCount = scoreboardRows.filter((r) => r.matched).length;
  const unroutedCount = scoreboardRows.length - matchedCount;

  useEffect(() => {
    setFillerIdx(0);
  }, [currentStage]);

  useEffect(() => {
    if (!isRunning || scoreboardRows.length > 0) return;
    const phrases = STAGE_FILLER_MESSAGES[currentStage] || STAGE_FILLER_MESSAGES.understand;
    const timer = setInterval(() => {
      setFillerIdx((prev) => (prev + 1) % phrases.length);
    }, 3200);
    return () => clearInterval(timer);
  }, [isRunning, scoreboardRows.length, currentStage]);

  const activePhrases = STAGE_FILLER_MESSAGES[currentStage] || STAGE_FILLER_MESSAGES.understand;
  const currentFiller = activePhrases[fillerIdx % activePhrases.length];
  const recentLogs = activityLog.slice(-5);

  return (
    <section
      aria-labelledby="scoreboard-title"
      className="bg-[#FFFFFF] border border-[#DCE1E9] rounded-xl shadow-xs overflow-hidden flex flex-col h-full min-w-0"
    >
      {/* Pane Header */}
      <div className="bg-[#F1F4F8] border-b border-[#DCE1E9] px-4 py-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex items-center gap-2 min-w-0">
          <CapPill line="NS" code="AD" label="AI Discovery" />
          <h2 id="scoreboard-title" className="text-xs font-semibold text-[#4A5568] whitespace-nowrap">
            Without your URL
          </h2>
        </div>
        <div className="flex items-center gap-2" aria-live="polite">
          <CapPill line="NS" code="NC" label={`${unroutedCount} NOT CITED`} />
          <CapPill line="EW" code="CT" label={`${matchedCount} CITED`} />
        </div>
      </div>

      {/* Prominent Site Understanding Card */}
      {understandData && (
        <div className="bg-gradient-to-br from-blue-50/90 to-[#FFFFFF] border-b border-blue-200/80 p-5 flex items-start gap-3.5 animate-row-in">
          <div className="w-9 h-9 rounded-lg bg-[#005EC4]/10 border border-[#005EC4]/20 flex items-center justify-center shrink-0 mt-0.5">
            <FileText className="w-5 h-5 text-[#005EC4]" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#005EC4] mb-1">
              Site Understanding
            </div>
            <h3 className="text-base sm:text-lg font-bold text-[#181D24] mb-1 break-words leading-snug">
              {understandData.siteName || 'Target Website'}
            </h3>
            <p className="text-sm text-[#334155] leading-relaxed break-words">
              {understandData.summary || 'Crawled and parsed. Ready to test what users search for.'}
            </p>
          </div>
        </div>
      )}

      {/* Rows */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden stable-scroll">
        {scoreboardRows.length === 0 ? (
          isRunning ? (
            <div className="p-5 space-y-4">
              <div className="flex items-center gap-3 p-3.5 rounded-xl bg-blue-50/60 border border-blue-200/80">
                <Loader2 className="w-5 h-5 text-[#005EC4] animate-spin shrink-0" aria-hidden />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#181D24]">
                    {currentStage === 'understand' ? 'Analyzing target website...' : 'Running buyer discovery queries...'}
                  </p>
                  <p key={fillerIdx} className="text-xs text-[#4A5568] mt-0.5 animate-row-in">
                    {currentFiller}
                  </p>
                </div>
              </div>

              {recentLogs.length > 0 && (
                <div className="rounded-xl bg-[#181D24] border border-[#2A313C] p-3.5 font-mono-chivo text-[11px] space-y-1.5">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold mb-1">
                    Live Stream Activity
                  </div>
                  {recentLogs.map((entry) => (
                    <div key={entry.id} className="flex items-start gap-2 text-zinc-200 animate-row-in">
                      <span className="text-zinc-500 shrink-0 tabular-nums">{entry.time}</span>
                      <span className={entry.kind === 'error' ? 'text-[#FFB4A6]' : entry.kind === 'done' ? 'text-[#8BE3B0]' : 'text-zinc-200'}>
                        {entry.message}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="px-6 py-10 text-center text-[#4A5568] text-sm leading-relaxed">
              <Search className="w-8 h-8 mx-auto mb-3 text-[#94A3B8]" aria-hidden />
              Paste a product URL and press <strong className="font-semibold text-[#181D24]">Operate</strong>.
              <br className="hidden sm:inline" /> The 20 buyer queries stream in here as Gemini answers them.
            </div>
          )
        ) : (
          <div>
            {/* Clear column headers */}
            <div className="px-4 py-2 bg-[#F7F8FA] border-b border-[#DCE1E9] flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              <span>Users search for</span>
              <span>AI cites your site?</span>
            </div>
            <ul className="divide-y divide-[#DCE1E9]">
              {scoreboardRows.map((row, idx) => {
                const isExpanded = expandedIndex === idx;
                const panelId = `score-row-${idx}`;
                return (
                  <li key={idx} className="animate-row-in">
                    <button
                      type="button"
                      onClick={() => setExpandedIndex(isExpanded ? null : idx)}
                      aria-expanded={isExpanded}
                      aria-controls={panelId}
                      className="w-full text-left px-4 py-3 pointer-coarse:min-h-11 flex items-start sm:items-center gap-2.5 cursor-pointer hover:bg-[#F7F8FA] transition-colors"
                    >
                      {row.matched ? (
                        <CheckCircle2 className="w-4 h-4 text-[#009645] shrink-0 mt-0.5 sm:mt-0" aria-label="Cited" />
                      ) : (
                        <XCircle className="w-4 h-4 text-[#D42E12] shrink-0 mt-0.5 sm:mt-0" aria-label="Not cited" />
                      )}
                      <span className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                        <span className="text-[13px] sm:text-xs font-medium text-[#181D24] line-clamp-2 sm:line-clamp-1 sm:flex-1 min-w-0">
                          {row.query}
                        </span>
                        <span className="flex items-center gap-2 shrink-0">
                          {row.matched ? (
                            <CapPill line="EW" code="CT" label={`Cited (${row.citationCount})`} />
                          ) : (
                            <CapPill line="NS" code="MS" label="Not cited" />
                          )}
                        </span>
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#64748B] shrink-0 mt-0.5 sm:mt-0 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                        aria-hidden
                      />
                    </button>

                    {isExpanded && (
                      <div id={panelId} className="px-4 pb-3 pt-2 bg-[#F7F8FA] border-t border-[#DCE1E9] text-xs space-y-2">
                        <p className="font-semibold text-[#4A5568]">
                          {row.matched ? 'AI answer citing your site' : 'AI answer (competitors cited instead of your site)'}
                        </p>
                        <p className="font-mono-chivo text-[11px] leading-relaxed text-[#181D24] bg-white p-2.5 rounded border border-[#DCE1E9] whitespace-pre-wrap break-words">
                          {row.snippet || 'No citation snippet recorded for this query.'}
                        </p>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
};
