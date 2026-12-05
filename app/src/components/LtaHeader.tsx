import React, { useState, useEffect, useRef } from 'react';
import { CapPill } from './CapPill';
import { Key, Download, ExternalLink, Play, CalendarClock, Check, FileDiff, ChevronDown } from 'lucide-react';

interface LtaHeaderProps {
  url: string;
  onUrlChange: (url: string) => void;
  onStartRun: () => void;
  isRunning: boolean;
  runId: string | null;
  apiKey: string;
  onApiKeyChange: (key: string) => void;
}

export const LtaHeader: React.FC<LtaHeaderProps> = ({
  url,
  onUrlChange,
  onStartRun,
  isRunning,
  runId,
  apiKey,
  onApiKeyChange,
}) => {
  const [showKeyBar, setShowKeyBar] = useState(false);
  const [showActions, setShowActions] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const [scheduled, setScheduled] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setScheduled(false);
    setShowActions(false);
    if (runId) {
      fetch(`/api/runs/${runId}/schedule`)
        .then((res) => res.json())
        .then((data) => setScheduled(Boolean(data && data.scheduled)))
        .catch(() => {});
    }
  }, [runId]);

  useEffect(() => {
    if (!showActions) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowActions(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [showActions]);

  const handleSchedule = async () => {
    if (!runId || scheduling) return;
    setScheduling(true);
    try {
      const res = await fetch(`/api/runs/${runId}/schedule`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(apiKey ? { 'x-goog-api-key': apiKey } : {}),
        },
        body: JSON.stringify({ schedule: '0 9 * * 1', timeZone: 'Asia/Singapore' }),
      });
      const data = await res.json();
      if (data.ok) {
        setScheduled(true);
      }
    } catch {}
    setScheduling(false);
  };

  const canStart = !isRunning && url.trim().length > 0;

  return (
    <header className="bg-[#181D24] text-white border-b-4 border-[#009645] px-4 md:px-6 py-2.5 lg:sticky lg:top-0 z-50 shadow-md">
      <div className="max-w-7xl mx-auto flex flex-wrap lg:flex-nowrap items-center gap-3">
        {/* Brand */}
        <div className="flex items-center gap-2 shrink-0">
          <CapPill line="DT" code="CP1" label="AI" />
          <h1 className="font-bold tracking-tight text-base sm:text-lg font-mono-chivo text-white whitespace-nowrap">
            Cite<span className="text-[#009645]">Patch</span>
          </h1>
        </div>

        {/* URL input + Operate */}
        <form
          noValidate
          className="order-3 lg:order-2 w-full lg:w-auto lg:flex-1 flex items-center gap-2 lg:max-w-2xl lg:mx-auto"
          onSubmit={(e) => {
            e.preventDefault();
            if (canStart) onStartRun();
          }}
        >
          <label htmlFor="target-url" className="sr-only">
            Product URL
          </label>
          <input
            id="target-url"
            type="url"
            inputMode="url"
            autoComplete="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            value={url}
            onChange={(e) => onUrlChange(e.target.value)}
            placeholder="Paste a website URL (e.g. https://everyround.live)"
            className="min-w-0 flex-1 bg-[#1E232B] border border-[#334155] rounded-lg px-3 py-1.5 max-sm:min-h-11 text-sm text-white placeholder-zinc-400 focus:outline-none focus:border-[#005EC4] focus:ring-1 focus:ring-[#005EC4]"
          />
          <button
            type="submit"
            disabled={!canStart}
            data-action="primary-cta"
            className="bg-[#009645] hover:bg-[#007A38] disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-1.5 max-sm:min-h-11 rounded-lg text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-current" aria-hidden />
            <span>{isRunning ? 'Running' : 'Operate'}</span>
          </button>
        </form>

        {/* Compact Right Controls */}
        <div className="order-2 lg:order-3 ml-auto lg:ml-0 flex items-center gap-2 shrink-0">
          {runId && (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setShowActions((v) => !v)}
                aria-expanded={showActions}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2A313C] hover:bg-[#334155] border border-[#334155] text-white transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#009645]" aria-hidden />
                <span>Export</span>
                <ChevronDown className={`w-3.5 h-3.5 text-zinc-400 transition-transform ${showActions ? 'rotate-180' : ''}`} aria-hidden />
              </button>

              {showActions && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl bg-[#1E232B] border border-[#334155] shadow-xl py-1.5 z-50 text-xs">
                  <a
                    href={`/preview/${runId}/`}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setShowActions(false)}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-zinc-100 hover:bg-[#2A313C] transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#7FB2EE]" aria-hidden />
                    <span>Open Rendered Preview</span>
                  </a>
                  <a
                    href={`/api/runs/${runId}/download.diff`}
                    onClick={() => setShowActions(false)}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-zinc-100 hover:bg-[#2A313C] transition-colors"
                  >
                    <FileDiff className="w-3.5 h-3.5 text-[#8BE3B0]" aria-hidden />
                    <span>Download Patch (.diff)</span>
                  </a>
                  <a
                    href={`/api/runs/${runId}/download.zip`}
                    onClick={() => setShowActions(false)}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-zinc-100 hover:bg-[#2A313C] transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 text-[#8BE3B0]" aria-hidden />
                    <span>Download Bundle (.zip)</span>
                  </a>
                  <div className="my-1 border-t border-[#2A313C]" />
                  <button
                    type="button"
                    onClick={handleSchedule}
                    disabled={scheduling || scheduled}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-zinc-100 hover:bg-[#2A313C] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {scheduled ? (
                      <Check className="w-3.5 h-3.5 text-[#009645]" aria-hidden />
                    ) : (
                      <CalendarClock className="w-3.5 h-3.5 text-amber-400" aria-hidden />
                    )}
                    <span>{scheduled ? 'Scheduled weekly' : scheduling ? 'Scheduling…' : 'Schedule weekly check'}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowKeyBar(!showKeyBar)}
            aria-expanded={showKeyBar}
            aria-controls="byo-key-bar"
            aria-label={apiKey ? 'Gemini API key set' : 'BYO Gemini API key'}
            title={apiKey ? 'Gemini API key set' : 'BYO Gemini API key'}
            className={`inline-flex items-center justify-center p-2 rounded-lg transition-colors border cursor-pointer ${
              apiKey
                ? 'bg-emerald-950/50 border-emerald-600 text-emerald-300'
                : 'bg-[#1E232B] border-[#334155] text-zinc-300 hover:border-zinc-500'
            }`}
          >
            <Key className="w-4 h-4" aria-hidden />
          </button>
        </div>
      </div>

      {/* Collapsible BYO Key Bar */}
      {showKeyBar && (
        <div
          id="byo-key-bar"
          className="max-w-7xl mx-auto mt-2.5 pt-2.5 border-t border-[#2A313C] flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 text-xs"
        >
          <label htmlFor="byo-key" className="text-zinc-300 font-medium">
            Gemini API key
          </label>
          <input
            id="byo-key"
            type="password"
            autoComplete="off"
            value={apiKey}
            onChange={(e) => onApiKeyChange(e.target.value)}
            placeholder="AIzaSy..."
            className="bg-[#1E232B] border border-[#334155] rounded-lg px-2.5 py-1 text-white w-full sm:flex-1 sm:max-w-sm placeholder-zinc-500 focus:outline-none focus:border-[#005EC4]"
          />
          <span className="text-zinc-400 text-[11px]">Stored in this tab's sessionStorage only</span>
        </div>
      )}
    </header>
  );
};
