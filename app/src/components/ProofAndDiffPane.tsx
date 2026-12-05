import React, { useEffect, useState } from 'react';
import { CapPill } from './CapPill';
import { FileCode, ChevronDown, Check, X, Lock, Loader2, Sparkles } from 'lucide-react';

interface FrozenTestRow {
  question: string;
  expectedAnswer: string;
  baselineReason?: string;
  baselinePassed?: boolean;
  afterReason?: string;
  afterPassed?: boolean;
  passed: boolean;
}

interface ProofAndDiffPaneProps {
  runId: string | null;
  baselineMetrics: { score: number; total: number; evaluated?: number; done?: boolean; details?: string };
  afterMetrics: { score: number; total: number; evaluated?: number; done?: boolean; details?: string };
  testsFrozen: FrozenTestRow[];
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
  metrics: { score: number; total: number; evaluated?: number; done?: boolean };
  selected: boolean;
  onSelect: () => void;
}> = ({ side, metrics, selected, onSelect }) => {
  const isA = side === 'A';
  const total = metrics.total || 10;
  const evaluated = metrics.evaluated ?? 0;
  const isDone = Boolean(metrics.done);
  const isGrading = !isDone && evaluated > 0;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`w-full text-left rounded-xl p-3 sm:p-4 flex flex-col justify-between border-2 transition-all cursor-pointer ${
        isA
          ? selected
            ? 'bg-red-50/40 border-[#D42E12] shadow-sm ring-2 ring-[#D42E12]/15'
            : 'bg-[#F7F8FA] border-[#DCE1E9] hover:border-[#94A3B8]'
          : selected
            ? 'bg-emerald-50/70 border-[#009645] shadow-sm ring-2 ring-[#009645]/15'
            : 'bg-emerald-50/30 border-emerald-200 hover:border-[#009645]/60'
      }`}
    >
      <div>
        <div className="flex flex-col items-start gap-1.5 min-[480px]:flex-row min-[480px]:items-center min-[480px]:justify-between mb-2">
          <h3 className={`text-[11px] sm:text-xs font-bold uppercase tracking-wider ${isA ? 'text-[#4A5568]' : 'text-emerald-800'}`}>
            {isA ? 'Before' : 'After'} {selected && <span className="ml-1 text-[10px] font-semibold opacity-75">(Viewing)</span>}
          </h3>
          {isA ? (
            <CapPill line="NS" code="BL" label="Baseline" />
          ) : (
            <CapPill line="EW" code="PT" label="Patched" />
          )}
        </div>
        {isDone ? (
          <div
            className={`text-[34px] sm:text-[42px] font-bold font-mono-chivo tabular-nums leading-none animate-row-in ${
              isA ? 'text-[#D42E12]' : 'text-[#009645]'
            }`}
            aria-label={`${metrics.score} of ${total} passed`}
          >
            {metrics.score}
            <span className="text-lg sm:text-xl text-[#94A3B8]">/{total}</span>
          </div>
        ) : isGrading ? (
          <div className="flex items-center gap-2 py-2 text-[#005EC4]">
            <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden />
            <span className="text-sm font-mono-chivo font-semibold tabular-nums">
              Grading {evaluated}/{total}...
            </span>
          </div>
        ) : (
          <div
            className="text-[34px] sm:text-[42px] font-bold font-mono-chivo tabular-nums leading-none text-[#94A3B8]"
            aria-label="Not graded yet"
          >
            –<span className="text-lg sm:text-xl text-[#94A3B8]">/{total}</span>
          </div>
        )}
      </div>
      <p className={`mt-3 text-xs ${isA ? 'text-[#4A5568]' : 'text-emerald-900'}`}>
        {isA ? 'Current live site' : 'Patched site'}
        <span className="block mt-0.5 text-[11px] opacity-75">
          {!isDone
            ? isGrading
              ? 'Final score appears when all 10 finish'
              : 'Not graded yet'
            : selected
              ? 'Showing results below'
              : `Click to view ${isA ? 'Before' : 'After'} answers`}
        </span>
      </p>
    </button>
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
  const [selectedSide, setSelectedSide] = useState<'A' | 'B'>('A');
  const [expandedTest, setExpandedTest] = useState<number | null>(null);
  const [expandedFile, setExpandedFile] = useState<number | null>(0);

  // Switch automatically to Side B and highlight the first improved question once Side B finishes
  useEffect(() => {
    if (afterMetrics.done) {
      setSelectedSide('B');
      const firstImproved = testsFrozen.findIndex((t) => t.baselinePassed === false && t.passed === true);
      if (firstImproved !== -1) {
        setExpandedTest(firstImproved);
      }
    }
  }, [afterMetrics.done]);

  const improvedCount = testsFrozen.filter((t) => t.baselinePassed === false && t.passed === true).length;

  return (
    <section
      aria-label="Proof and patch"
      className="bg-[#FFFFFF] border border-[#DCE1E9] rounded-xl shadow-xs overflow-hidden flex flex-col h-full min-w-0"
    >
      {/* Pane Header Tabs */}
      <div className="bg-[#F1F4F8] border-b border-[#DCE1E9] px-4 py-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex items-center gap-2 min-w-0">
          <CapPill line="CC" code="PP" label="Patch Proof" />
          <span className="text-xs font-semibold text-[#4A5568] whitespace-nowrap">Reading your site directly</span>
        </div>
        <div className="grid grid-cols-2 w-full sm:w-auto sm:flex items-center gap-1 bg-[#E2E8F0] p-1 rounded-lg">
          <button type="button" aria-pressed={activeTab === 'proof'} aria-label="Before / After Proof" onClick={() => setActiveTab('proof')} className={segmentBtn(activeTab === 'proof')}>
            <span className="sm:hidden">Proof</span>
            <span className="hidden sm:inline">Before / After Proof</span>
          </button>
          <button type="button" aria-pressed={activeTab === 'diff'} aria-label="Git Diff" onClick={() => setActiveTab('diff')} className={segmentBtn(activeTab === 'diff')}>
            Git Diff
          </button>
        </div>
      </div>

      {activeTab === 'proof' ? (
        <div className="flex-1 overflow-y-auto overflow-x-hidden stable-scroll p-3 sm:p-4 space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <ScoreCard
              side="A"
              metrics={baselineMetrics}
              selected={selectedSide === 'A'}
              onSelect={() => setSelectedSide('A')}
            />
            <ScoreCard
              side="B"
              metrics={afterMetrics}
              selected={selectedSide === 'B'}
              onSelect={() => setSelectedSide('B')}
            />
          </div>

          {/* Frozen 10 table */}
          <div className="border border-[#DCE1E9] rounded-xl overflow-hidden">
            <div className="bg-[#F1F4F8] px-4 py-2.5 border-b border-[#DCE1E9] flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-bold text-[#181D24] min-w-0">
                    {selectedSide === 'A' ? 'Before Patch' : 'After Patch'} · 10 Test Questions
                  </h3>
                  {afterMetrics.done && improvedCount > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-[#007A38] border border-emerald-300">
                      <Sparkles className="w-3 h-3" aria-hidden />
                      +{improvedCount} Improved
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  Same 10 questions locked before patching so Before and After are tested fairly.
                </p>
              </div>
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
                  const sideGraded = selectedSide === 'A'
                    ? test.baselineReason !== undefined || test.baselinePassed !== undefined
                    : test.afterReason !== undefined || test.afterPassed !== undefined;
                  const sidePassed = selectedSide === 'A'
                    ? Boolean(test.baselinePassed)
                    : Boolean(test.afterPassed ?? test.passed);
                  const isImproved = test.baselinePassed === false && Boolean(test.afterPassed ?? test.passed);
                  const panelId = `frozen-test-${idx}`;
                  return (
                    <li
                      key={idx}
                      className={`animate-row-in ${isImproved && selectedSide === 'B' ? 'bg-emerald-50/40' : ''}`}
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedTest(isExpanded ? null : idx)}
                        aria-expanded={isExpanded}
                        aria-controls={panelId}
                        className="w-full text-left px-4 py-2.5 pointer-coarse:min-h-11 flex items-start sm:items-center gap-2.5 cursor-pointer text-xs hover:bg-[#F7F8FA] transition-colors"
                      >
                        {!sideGraded ? (
                          <Lock className="w-4 h-4 text-[#C87C06] shrink-0 mt-0.5 sm:mt-0" aria-label="Locked, not graded yet" />
                        ) : sidePassed ? (
                          <Check className="w-4 h-4 text-[#009645] shrink-0 mt-0.5 sm:mt-0" aria-label="Passed" />
                        ) : (
                          <X className="w-4 h-4 text-[#D42E12] shrink-0 mt-0.5 sm:mt-0" aria-label="Failed" />
                        )}
                        <span className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5">
                          <span className="font-medium text-[13px] sm:text-xs text-[#181D24] line-clamp-2 sm:line-clamp-1 sm:flex-1 min-w-0">
                            {test.question}
                          </span>
                          <span className="flex items-center gap-1.5 shrink-0">
                            {isImproved && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#009645] text-white">
                                <Sparkles className="w-2.5 h-2.5" aria-hidden />
                                FIXED
                              </span>
                            )}
                            {sideGraded && (
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                                  sidePassed
                                    ? 'bg-emerald-100 text-[#007A38]'
                                    : 'bg-red-100 text-[#B5260E]'
                                }`}
                              >
                                {sidePassed ? 'Pass' : 'Fail'}
                              </span>
                            )}
                          </span>
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#64748B] shrink-0 mt-0.5 sm:mt-0 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                          aria-hidden
                        />
                      </button>
                      {isExpanded && (
                        <div id={panelId} className="px-4 py-3 bg-[#F7F8FA] border-t border-[#DCE1E9] space-y-2.5 text-xs">
                          {test.expectedAnswer && (
                            <div className="p-2.5 rounded-lg bg-white border border-[#DCE1E9]">
                              <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] mb-1">
                                Expected Ground-Truth Fact
                              </div>
                              <p className="text-[#181D24] leading-relaxed break-words">{test.expectedAnswer}</p>
                            </div>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div
                              className={`p-2.5 rounded-lg border ${
                                test.baselinePassed === false
                                  ? 'bg-red-50/70 border-red-200'
                                  : test.baselinePassed === true
                                    ? 'bg-white border-[#DCE1E9]'
                                    : 'bg-white border-[#DCE1E9]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[#B5260E]">
                                  Before Patch
                                </span>
                                {test.baselinePassed !== undefined && (
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                      test.baselinePassed ? 'bg-emerald-100 text-[#007A38]' : 'bg-red-100 text-[#B5260E]'
                                    }`}
                                  >
                                    {test.baselinePassed ? 'Pass' : 'Fail'}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] leading-relaxed text-[#334155] break-words">
                                {test.baselineReason || 'Not graded yet.'}
                              </p>
                            </div>
                            <div
                              className={`p-2.5 rounded-lg border ${
                                (test.afterPassed ?? test.passed) && test.afterReason !== undefined
                                  ? 'bg-emerald-50/80 border-emerald-300'
                                  : 'bg-white border-[#DCE1E9]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[#007A38]">
                                  After Patch
                                </span>
                                {test.afterReason !== undefined && (
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                      (test.afterPassed ?? test.passed) ? 'bg-emerald-100 text-[#007A38]' : 'bg-red-100 text-[#B5260E]'
                                    }`}
                                  >
                                    {(test.afterPassed ?? test.passed) ? 'Pass' : 'Fail'}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] leading-relaxed text-[#181D24] break-words">
                                {test.afterReason || 'Not graded yet.'}
                              </p>
                            </div>
                          </div>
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
          <div className="bg-[#F1F4F8] border-b border-[#DCE1E9] px-4 py-2 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#4A5568]">
              {patchFiles.length > 0 ? `${patchFiles.length} file${patchFiles.length === 1 ? '' : 's'} changed` : 'Multi-file Git Diff'}
            </span>
          </div>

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
        </div>
      )}
    </section>
  );
};
