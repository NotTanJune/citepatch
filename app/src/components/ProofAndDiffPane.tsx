import React, { useState } from 'react';
import { CapPill } from './CapPill';
import { FileCode, ChevronDown, Check, X, Lock } from 'lucide-react';

interface ProofAndDiffPaneProps {
  runId: string | null;
  baselineMetrics: { score: number; total: number; details?: string };
  afterMetrics: { score: number; total: number; details?: string };
  testsFrozen: Array<{ question: string; expectedAnswer: string; baselineReason?: string; afterReason?: string; passed: boolean }>;
  patchFiles: Array<{ path: string; status: 'added' | 'modified'; diff: string }>;
}

const segmentBtn = (active: boolean) =>
  `max-sm:min-h-11 pointer-coarse:min-h-11 px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
    active ? 'bg-white text-[#181D24] shadow-xs' : 'text-[#4A5568] hover:text-[#181D24]'
  }`;

function diffLineClass(line: string): string {
  if (line.startsWith('+++') || line.startsWith('---')) return 'text-zinc-400';
  if (line.startsWith('+')) return 'bg-[#009645]/20 text-[#8BE3B0]';
  if (line.startsWith('-')) return 'bg-[#D42E12]/20 text-[#FFB4A6]';
  if (line.startsWith('@@')) return 'text-[#7FB2EE]';
  if (line.startsWith('diff --git') || line.startsWith('index ') || line.startsWith('new file mode')) return 'text-zinc-500';
  return 'text-zinc-200';
}

function computeDiffStats(diff: string): { added: number; removed: number; compactLines: string[] } {
  const rawLines = diff.trimEnd().split('\n');
  let added = 0;
  let removed = 0;
  const compactLines: string[] = [];

  for (const line of rawLines) {
    if (line.startsWith('diff --git') || line.startsWith('index ') || line.startsWith('new file mode') || line.startsWith('---') || line.startsWith('+++')) {
      continue;
    }
    if (line.startsWith('+')) {
      added++;
      compactLines.push(line.length > 260 ? `${line.slice(0, 260)} … (+${line.length - 260} chars)` : line);
    } else if (line.startsWith('-')) {
      removed++;
      compactLines.push(line.length > 260 ? `${line.slice(0, 260)} … (+${line.length - 260} chars)` : line);
    } else if (line.startsWith('@@')) {
      compactLines.push(line);
    }
  }

  return { added, removed, compactLines };
}

const DiffBlock: React.FC<{ lines: string[] }> = ({ lines }) => {
  const MAX_LINES = 40;
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? lines : lines.slice(0, MAX_LINES);
  const hiddenCount = Math.max(0, lines.length - MAX_LINES);

  return (
    <div className="bg-[#1E232B] rounded border border-[#2A313C] max-h-64 overflow-y-auto overflow-x-auto">
      <pre className="text-[11px] leading-relaxed py-2">
        {visible.map((line, i) => (
          <span key={i} className={`block px-3 whitespace-pre-wrap break-words ${diffLineClass(line)}`}>
            {line || ' '}
          </span>
        ))}
      </pre>
      {hiddenCount > 0 && !showAll && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="w-full py-1.5 text-[11px] font-semibold text-[#7FB2EE] hover:text-white bg-[#181D24] border-t border-[#2A313C] cursor-pointer"
        >
          Show {hiddenCount} more changed lines
        </button>
      )}
    </div>
  );
};

const ScoreCard: React.FC<{
  side: 'A' | 'B';
  metrics: { score: number; total: number };
}> = ({ side, metrics }) => {
  const isA = side === 'A';
  const graded = metrics.total > 0;
  const total = metrics.total || 10;
  return (
    <div
      className={`rounded-xl p-3 sm:p-4 flex flex-col justify-between border ${
        isA ? 'bg-[#F7F8FA] border-[#DCE1E9]' : 'bg-emerald-50/50 border-emerald-200'
      }`}
    >
      <div>
        <div className="flex flex-col items-start gap-1.5 min-[480px]:flex-row min-[480px]:items-center min-[480px]:justify-between mb-2">
          <h3 className={`text-[11px] sm:text-xs font-bold uppercase tracking-wider ${isA ? 'text-[#4A5568]' : 'text-emerald-800'}`}>
            Side {side}
          </h3>
          {isA ? (
            <CapPill line="NS" code="BL" label="Baseline" />
          ) : (
            <CapPill line="EW" code="PT" label="Patched" />
          )}
        </div>
        <div
          className={`text-[34px] sm:text-[42px] font-bold font-mono-chivo tabular-nums leading-none ${
            graded ? (isA ? 'text-[#D42E12]' : 'text-[#009645]') : 'text-[#94A3B8]'
          }`}
          aria-label={graded ? `${metrics.score} of ${total} passed` : 'Not graded yet'}
        >
          {graded ? metrics.score : '–'}
          <span className="text-lg sm:text-xl text-[#94A3B8]">/{total}</span>
        </div>
      </div>
      <p className={`mt-3 text-xs ${isA ? 'text-[#4A5568]' : 'text-emerald-900'}`}>
        {isA ? 'Current site via URL Context' : 'Patched preview via URL Context'}
        {!graded && <span className="block mt-0.5 opacity-80">Not graded yet</span>}
      </p>
    </div>
  );
};

export const ProofAndDiffPane: React.FC<ProofAndDiffPaneProps> = ({
  runId,
  baselineMetrics,
  afterMetrics,
  testsFrozen,
  patchFiles,
}) => {
  const [activeTab, setActiveTab] = useState<'proof' | 'diff'>('proof');
  const [viewMode, setViewMode] = useState<'raw' | 'preview'>('raw');
  const [expandedTest, setExpandedTest] = useState<number | null>(null);
  const [expandedFile, setExpandedFile] = useState<number | null>(0);

  return (
    <section
      aria-label="Proof and patch"
      className="bg-[#FFFFFF] border border-[#DCE1E9] rounded-xl shadow-xs overflow-hidden flex flex-col h-full min-w-0"
    >
      {/* Pane Header Tabs */}
      <div className="bg-[#F1F4F8] border-b border-[#DCE1E9] px-4 py-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex items-center gap-2 min-w-0">
          <CapPill line="CC" code="FP" label="Freeze 10 & Proof" />
          <span className="text-xs font-semibold text-[#4A5568] whitespace-nowrap">Side A vs Side B</span>
        </div>
        <div className="grid grid-cols-2 w-full sm:w-auto sm:flex items-center gap-1 bg-[#E2E8F0] p-1 rounded-lg">
          <button type="button" aria-pressed={activeTab === 'proof'} aria-label="Before / After Proof" onClick={() => setActiveTab('proof')} className={segmentBtn(activeTab === 'proof')}>
            <span className="sm:hidden">Proof</span>
            <span className="hidden sm:inline">Before / After Proof</span>
          </button>
          <button type="button" aria-pressed={activeTab === 'diff'} aria-label="Git Diff & Preview" onClick={() => setActiveTab('diff')} className={segmentBtn(activeTab === 'diff')}>
            <span className="sm:hidden">Diff & Preview</span>
            <span className="hidden sm:inline">Git Diff & Preview</span>
          </button>
        </div>
      </div>

      {activeTab === 'proof' ? (
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <ScoreCard side="A" metrics={baselineMetrics} />
            <ScoreCard side="B" metrics={afterMetrics} />
          </div>

          {/* Frozen 10 table */}
          <div className="border border-[#DCE1E9] rounded-xl overflow-hidden">
            <div className="bg-[#F1F4F8] px-4 py-2.5 border-b border-[#DCE1E9] flex items-center justify-between gap-3">
              <h3 className="text-xs font-bold text-[#181D24] min-w-0">
                Frozen Proof · 10 questions locked before the patch
              </h3>
              <CapPill line="CC" code={testsFrozen.length > 0 ? 'LK' : 'PD'} label={testsFrozen.length > 0 ? 'LOCKED' : 'PENDING'} />
            </div>
            {testsFrozen.length === 0 ? (
              <div className="px-6 py-8 text-center text-[#4A5568] text-xs leading-relaxed">
                The 10 test questions lock here before any patch is written.
              </div>
            ) : (
              <ul className="divide-y divide-[#DCE1E9]">
                {testsFrozen.map((test, idx) => {
                  const isExpanded = expandedTest === idx;
                  const graded = test.afterReason !== undefined;
                  const panelId = `frozen-test-${idx}`;
                  return (
                    <li key={idx} className="animate-row-in">
                      <button
                        type="button"
                        onClick={() => setExpandedTest(isExpanded ? null : idx)}
                        aria-expanded={isExpanded}
                        aria-controls={panelId}
                        className="w-full text-left px-4 py-2.5 pointer-coarse:min-h-11 flex items-start sm:items-center gap-2.5 cursor-pointer text-xs hover:bg-[#F7F8FA] transition-colors"
                      >
                        {!graded ? (
                          <Lock className="w-4 h-4 text-[#C87C06] shrink-0 mt-0.5 sm:mt-0" aria-label="Locked, not graded yet" />
                        ) : test.passed ? (
                          <Check className="w-4 h-4 text-[#009645] shrink-0 mt-0.5 sm:mt-0" aria-label="Passed" />
                        ) : (
                          <X className="w-4 h-4 text-[#D42E12] shrink-0 mt-0.5 sm:mt-0" aria-label="Failed" />
                        )}
                        <span className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                          <span className="font-medium text-[13px] sm:text-xs text-[#181D24] line-clamp-2 sm:line-clamp-1 sm:flex-1 min-w-0">
                            {test.question}
                          </span>
                          {test.expectedAnswer && (
                            <span className="font-mono-chivo text-[11px] text-[#4A5568] line-clamp-1 sm:max-w-[40%] sm:shrink-0">
                              {test.expectedAnswer}
                            </span>
                          )}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#64748B] shrink-0 mt-0.5 sm:mt-0 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                          aria-hidden
                        />
                      </button>
                      {isExpanded && (
                        <div id={panelId} className="px-4 py-2.5 bg-[#F7F8FA] border-t border-[#DCE1E9] text-[11px] leading-relaxed space-y-1.5 font-mono-chivo break-words">
                          {test.expectedAnswer && (
                            <div><span className="text-[#4A5568] font-semibold">Expected:</span> {test.expectedAnswer}</div>
                          )}
                          <div><span className="text-[#B5260E] font-semibold">Baseline grader:</span> {test.baselineReason || 'Not graded yet.'}</div>
                          <div><span className="text-[#007A38] font-semibold">After grader:</span> {test.afterReason || 'Not graded yet.'}</div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Diff Toolbar */}
          <div className="bg-[#F1F4F8] border-b border-[#DCE1E9] px-4 py-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#4A5568]">
              {patchFiles.length > 0 ? `${patchFiles.length} file${patchFiles.length === 1 ? '' : 's'} changed` : 'Multi-file Git Diff'}
            </span>
            <div className="flex items-center gap-1 bg-[#E2E8F0] p-1 rounded-lg">
              <button type="button" aria-pressed={viewMode === 'raw'} onClick={() => setViewMode('raw')} className={segmentBtn(viewMode === 'raw')}>
                Raw Diff
              </button>
              {runId && (
                <button type="button" aria-pressed={viewMode === 'preview'} onClick={() => setViewMode('preview')} className={segmentBtn(viewMode === 'preview')}>
                  Rendered Preview
                </button>
              )}
            </div>
          </div>

          {viewMode === 'raw' || !runId ? (
            <div className="flex-1 overflow-y-auto p-3 sm:p-4 bg-[#181D24] text-zinc-100 font-mono-chivo text-xs min-h-[200px] sm:min-h-[320px] space-y-2">
              {patchFiles.length === 0 ? (
                <div className="text-zinc-400 text-center py-12">
                  No patch files generated yet for this run.
                </div>
              ) : (
                patchFiles.map((file, idx) => {
                  const isFileOpen = expandedFile === idx;
                  const { added, removed, compactLines } = computeDiffStats(file.diff);
                  return (
                    <div key={idx} className="rounded-lg border border-[#2A313C] bg-[#1E232B]/70 overflow-hidden animate-row-in">
                      <button
                        type="button"
                        onClick={() => setExpandedFile(isFileOpen ? null : idx)}
                        aria-expanded={isFileOpen}
                        className="w-full px-3 py-2 flex items-center gap-2 text-left hover:bg-[#2A313C]/60 transition-colors cursor-pointer"
                      >
                        <FileCode className="w-4 h-4 text-amber-400 shrink-0" aria-hidden />
                        <span className="text-amber-300 font-semibold truncate flex-1">{file.path}</span>
                        <span className="shrink-0 text-[10px] font-bold text-[#8BE3B0] tabular-nums">+{added}</span>
                        {removed > 0 && (
                          <span className="shrink-0 text-[10px] font-bold text-[#FFB4A6] tabular-nums">-{removed}</span>
                        )}
                        <span className="shrink-0 text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#2A313C] text-zinc-300">
                          {file.status}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform ${isFileOpen ? 'rotate-180' : ''}`}
                          aria-hidden
                        />
                      </button>
                      {isFileOpen && (
                        <div className="p-2 border-t border-[#2A313C]">
                          <DiffBlock lines={compactLines} />
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <div className="relative flex-1 bg-white min-h-[60vh] lg:min-h-[560px]">
              <iframe
                src={`/preview/${runId}/`}
                className="absolute inset-0 w-full h-full border-0"
                title="Rendered patched preview"
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
};
