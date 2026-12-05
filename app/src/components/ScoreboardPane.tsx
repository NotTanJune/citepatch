import React, { useState } from 'react';
import { CapPill } from './CapPill';
import { Search, ChevronDown, FileText, CheckCircle2, XCircle } from 'lucide-react';

interface ScoreboardPaneProps {
  understandData: { summary?: string; siteName?: string } | null;
  scoreboardRows: Array<{ query: string; category: string; matched: boolean; citationCount: number; snippet?: string }>;
}

export const ScoreboardPane: React.FC<ScoreboardPaneProps> = ({
  understandData,
  scoreboardRows,
}) => {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const matchedCount = scoreboardRows.filter((r) => r.matched).length;
  const unroutedCount = scoreboardRows.length - matchedCount;

  return (
    <section
      aria-labelledby="scoreboard-title"
      className="bg-[#FFFFFF] border border-[#DCE1E9] rounded-xl shadow-xs overflow-hidden flex flex-col h-full min-w-0"
    >
      {/* Pane Header */}
      <div className="bg-[#F1F4F8] border-b border-[#DCE1E9] px-4 py-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex items-center gap-2 min-w-0">
          <CapPill line="NS" code="NS2" label="Live Scoreboard" />
          <h2 id="scoreboard-title" className="text-xs font-semibold text-[#4A5568] whitespace-nowrap">
            20 buyer queries
          </h2>
        </div>
        <div className="flex items-center gap-2" aria-live="polite">
          <CapPill line="NS" code="NS" label={`${unroutedCount} UNROUTED`} />
          <CapPill line="EW" code="EW" label={`${matchedCount} CITED`} />
        </div>
      </div>

      {/* Understand Summary */}
      {understandData && (
        <div className="bg-blue-50/50 border-b border-blue-100 p-3.5 flex items-start gap-3">
          <FileText className="w-5 h-5 text-[#005EC4] shrink-0 mt-0.5" aria-hidden />
          <div className="text-xs min-w-0">
            <h3 className="font-semibold text-[#181D24] mb-0.5 break-words">
              Site understanding: {understandData.siteName || 'Target URL'}
            </h3>
            <p className="text-[#4A5568] leading-relaxed break-words">
              {understandData.summary || 'Crawled and parsed. Ready to run the buyer queries.'}
            </p>
          </div>
        </div>
      )}

      {/* Rows */}
      <div className="flex-1 overflow-y-auto">
        {scoreboardRows.length === 0 ? (
          <div className="px-6 py-10 text-center text-[#4A5568] text-sm leading-relaxed">
            <Search className="w-8 h-8 mx-auto mb-3 text-[#94A3B8]" aria-hidden />
            Paste a product URL and press <strong className="font-semibold text-[#181D24]">Operate</strong>.
            <br className="hidden sm:inline" /> The 20 buyer queries stream in here as Gemini answers them.
          </div>
        ) : (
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
                        <span className="text-[11px] px-2 py-0.5 rounded bg-[#F1F4F8] text-[#4A5568] font-mono-chivo">
                          {row.category}
                        </span>
                        {row.matched ? (
                          <CapPill line="EW" code="EW" label={`${row.citationCount} Citations`} />
                        ) : (
                          <CapPill line="NS" code="NS" label="MISS" />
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
                      <p className="font-semibold text-[#4A5568]">Rival frequency and citation snippet</p>
                      <p className="font-mono-chivo text-[11px] leading-relaxed text-[#181D24] bg-white p-2.5 rounded border border-[#DCE1E9] whitespace-pre-wrap break-words">
                        {row.snippet || 'No citation snippet recorded for this query.'}
                      </p>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
};
