import React, { useState } from 'react';
import { CapPill } from './CapPill';
import { ShieldCheck, FileCode, Eye, ChevronDown, ChevronUp, Check, X } from 'lucide-react';

interface ProofAndDiffPaneProps {
  runId: string | null;
  baselineMetrics: { score: number; total: number; details?: string };
  afterMetrics: { score: number; total: number; details?: string };
  testsFrozen: Array<{ question: string; expectedAnswer: string; baselineReason?: string; afterReason?: string; passed: boolean }>;
  patchFiles: Array<{ path: string; status: 'added' | 'modified'; diff: string }>;
}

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

  return (
    <div className="bg-[#FFFFFF] border border-[#DCE1E9] rounded-xl shadow-xs overflow-hidden flex flex-col h-full">
      {/* Pane Header Tabs */}
      <div className="bg-[#F1F4F8] border-b border-[#DCE1E9] px-4 py-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CapPill line="CC" code="CC3" label="Freeze 10 & Proof" />
          <span className="text-xs font-semibold text-[#4A5568]">Side-A vs Side-B</span>
        </div>
        <div className="flex items-center gap-1 bg-[#E2E8F0] p-1 rounded-lg">
          <button
            onClick={() => setActiveTab('proof')}
            className={`px-3 py-1 rounded-md text-xs font-semibold transition-all ${
              activeTab === 'proof' ? 'bg-white text-[#181D24] shadow-xs' : 'text-[#4A5568] hover:text-[#181D24]'
            }`}
          >
            Monumental Proof
          </button>
          <button
            onClick={() => setActiveTab('diff')}
            className={`px-3 py-1 rounded-md text-xs font-semibold transition-all ${
              activeTab === 'diff' ? 'bg-white text-[#181D24] shadow-xs' : 'text-[#4A5568] hover:text-[#181D24]'
            }`}
          >
            Git Diff & Preview
          </button>
        </div>
      </div>

      {activeTab === 'proof' ? (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Monumental Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Side A */}
            <div className="bg-[#F7F8FA] border border-[#DCE1E9] rounded-xl p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-[#4A5568] uppercase tracking-wider">Side-A (Baseline)</span>
                  <CapPill line="NS" code="NS4" label="Uncited" />
                </div>
                <div className="text-[42px] font-bold font-mono-chivo text-[#D42E12] tabular-nums leading-none">
                  {baselineMetrics.score}<span className="text-xl text-zinc-400">/{baselineMetrics.total}</span>
                </div>
              </div>
              <p className="mt-3 text-xs text-[#4A5568]">
                Hard for AI models to parse structured feature citations and semantic pricing tables.
              </p>
            </div>

            {/* Side B */}
            <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-emerald-800 uppercase tracking-wider">Side-B (Patched)</span>
                  <CapPill line="EW" code="EW6" label="Fully Cited" />
                </div>
                <div className="text-[42px] font-bold font-mono-chivo text-[#009645] tabular-nums leading-none">
                  {afterMetrics.score}<span className="text-xl text-zinc-400">/{afterMetrics.total}</span>
                </div>
              </div>
              <p className="mt-3 text-xs text-emerald-900">
                Easier for AI answers to use & cite clean semantic markup and structured metadata.
              </p>
            </div>
          </div>

          {/* Frozen 10 Interchange Table */}
          <div className="border border-[#DCE1E9] rounded-xl overflow-hidden">
            <div className="bg-[#F1F4F8] px-4 py-2.5 border-b border-[#DCE1E9] flex items-center justify-between">
              <span className="text-xs font-bold text-[#181D24]">Circle-Amber CC Interchange Frozen 10</span>
              <CapPill line="CC" code="CC" label="LOCKED" />
            </div>
            <div className="divide-y divide-[#DCE1E9]">
              {testsFrozen.length === 0 ? (
                <div className="p-6 text-center text-zinc-400 text-xs">
                  Frozen 10 benchmark tests will appear after test freezing stage completes.
                </div>
              ) : (
                testsFrozen.map((test, idx) => {
                  const isExpanded = expandedTest === idx;
                  return (
                    <div key={idx} className="hover:bg-[#F7F8FA] animate-row-in">
                      <div
                        onClick={() => setExpandedTest(isExpanded ? null : idx)}
                        className="px-4 py-2.5 flex items-center justify-between cursor-pointer gap-3 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          {test.passed ? (
                            <Check className="w-4 h-4 text-[#009645] shrink-0" />
                          ) : (
                            <X className="w-4 h-4 text-[#D42E12] shrink-0" />
                          )}
                          <span className="font-medium text-[#181D24] truncate">{test.question}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono-chivo text-[11px] text-[#4A5568]">{test.expectedAnswer}</span>
                          {isExpanded ? <ChevronUp className="w-4 h-4 text-zinc-400" /> : <ChevronDown className="w-4 h-4 text-zinc-400" />}
                        </div>
                      </div>
                      {isExpanded && (
                        <div className="px-4 py-2 bg-[#F7F8FA] border-t border-[#DCE1E9] text-[11px] space-y-1.5 font-mono-chivo">
                          <div><span className="text-red-600 font-semibold">Baseline Grader:</span> {test.baselineReason || 'Failed to find citation.'}</div>
                          <div><span className="text-emerald-600 font-semibold">After Grader:</span> {test.afterReason || 'Successfully cited structured data.'}</div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col h-full overflow-hidden">
          {/* Diff Toolbar */}
          <div className="bg-[#F1F4F8] border-b border-[#DCE1E9] px-4 py-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-[#4A5568]">Multi-file Git Diff</span>
            <div className="flex items-center gap-1 bg-[#E2E8F0] p-1 rounded-lg text-xs">
              <button
                onClick={() => setViewMode('raw')}
                className={`px-2.5 py-0.5 rounded font-medium transition-all ${
                  viewMode === 'raw' ? 'bg-white text-[#181D24] shadow-xs' : 'text-[#4A5568]'
                }`}
              >
                Raw Diff
              </button>
              {runId && (
                <button
                  onClick={() => setViewMode('preview')}
                  className={`px-2.5 py-0.5 rounded font-medium transition-all ${
                    viewMode === 'preview' ? 'bg-white text-[#181D24] shadow-xs' : 'text-[#4A5568]'
                  }`}
                >
                  Rendered Preview
                </button>
              )}
            </div>
          </div>

          {viewMode === 'raw' ? (
            <div className="flex-1 overflow-y-auto p-4 bg-[#181D24] text-zinc-100 font-mono-chivo text-xs">
              {patchFiles.length === 0 ? (
                <div className="text-zinc-500 text-center py-12">
                  No patch files generated yet for this run.
                </div>
              ) : (
                patchFiles.map((file, idx) => (
                  <div key={idx} className="mb-4 animate-row-in">
                    <div className="text-amber-400 font-bold mb-1 flex items-center gap-2">
                      <FileCode className="w-4 h-4" />
                      <span>{file.path}</span>
                    </div>
                    <pre className="bg-[#1E232B] p-3 rounded border border-[#2A313C] overflow-x-auto text-[11px] leading-relaxed">
                      {file.diff}
                    </pre>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="flex-1 bg-white">
              {runId ? (
                <iframe
                  src={`/preview/${runId}/`}
                  className="w-full h-full border-0"
                  title="Rendered Patched Preview"
                />
              ) : (
                <div className="flex items-center justify-center h-full text-zinc-400 text-xs">
                  No active run preview available.
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
