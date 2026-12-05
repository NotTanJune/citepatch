import React, { useState } from 'react';
import { CapPill } from './CapPill';
import { Search, ChevronDown, ChevronUp, FileText, CheckCircle2, XCircle } from 'lucide-react';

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
    <div className="bg-[#FFFFFF] border border-[#DCE1E9] rounded-xl shadow-xs overflow-hidden flex flex-col h-full">
      {/* Pane Header */}
      <div className="bg-[#F1F4F8] border-b border-[#DCE1E9] px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CapPill line="NS" code="NS2" label="Live Scoreboard" />
          <span className="text-xs font-semibold text-[#4A5568]">20 Buyer Queries</span>
        </div>
        <div className="flex items-center gap-2">
          <CapPill line="NS" code="NS" label={`${unroutedCount} UNROUTED`} />
          <CapPill line="EW" code="EW" label={`${matchedCount} CITED`} />
        </div>
      </div>

      {/* Understand Drawer / Summary */}
      {understandData && (
        <div className="bg-blue-50/50 border-b border-blue-100 p-3.5 flex items-start gap-3">
          <FileText className="w-5 h-5 text-[#005EC4] shrink-0 mt-0.5" />
          <div className="text-xs">
            <h4 className="font-semibold text-[#181D24] mb-0.5">
              Site Understanding: {understandData.siteName || 'Target URL'}
            </h4>
            <p className="text-[#4A5568] leading-relaxed">
              {understandData.summary || 'Crawled and parsed successfully. Ready for AI query simulation.'}
            </p>
          </div>
        </div>
      )}

      {/* Rows Table */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#DCE1E9]">
        {scoreboardRows.length === 0 ? (
          <div className="p-8 text-center text-zinc-400 text-xs">
            <Search className="w-8 h-8 mx-auto mb-2 opacity-40 text-zinc-500" />
            Paste a URL and click Operate to run live buyer query scoreboard streaming.
          </div>
        ) : (
          scoreboardRows.map((row, idx) => {
            const isExpanded = expandedIndex === idx;
            return (
              <div key={idx} className="hover:bg-[#F7F8FA] transition-colors animate-row-in">
                <div
                  onClick={() => setExpandedIndex(isExpanded ? null : idx)}
                  className="px-4 py-3 flex items-center justify-between cursor-pointer gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {row.matched ? (
                      <CheckCircle2 className="w-4 h-4 text-[#009645] shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-[#D42E12] shrink-0" />
                    )}
                    <span className="text-xs font-medium text-[#181D24] truncate">
                      {row.query}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] px-2 py-0.5 rounded bg-[#F1F4F8] text-[#4A5568] font-mono-chivo">
                      {row.category}
                    </span>
                    {row.matched ? (
                      <CapPill line="EW" code="EW" label={`${row.citationCount} Citations`} />
                    ) : (
                      <CapPill line="NS" code="NS" label="MISS" />
                    )}
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-zinc-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-zinc-400" />
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="px-4 pb-3 pt-1 bg-[#F7F8FA] border-t border-[#DCE1E9] text-xs space-y-2">
                    <div>
                      <span className="font-semibold text-[#4A5568]">Rival Frequency & Citation Snippet:</span>
                      <p className="mt-1 font-mono-chivo text-[11px] text-[#181D24] bg-white p-2.5 rounded border border-[#DCE1E9]">
                        {row.snippet || 'No citation snippet recorded for this query run.'}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
