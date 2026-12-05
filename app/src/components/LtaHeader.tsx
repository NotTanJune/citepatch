import React, { useState, useEffect } from 'react';
import { CapPill } from './CapPill';
import { Key, Download, ExternalLink, Play, CalendarClock, Check, FileDiff } from 'lucide-react';

interface LtaHeaderProps {
  url: string;
  onUrlChange: (url: string) => void;
  onStartRun: () => void;
  isRunning: boolean;
  runId: string | null;
  apiKey: string;
  onApiKeyChange: (key: string) => void;
}

const secondaryAction =
  'inline-flex items-center justify-center gap-1.5 min-w-11 max-sm:min-h-11 pointer-coarse:min-h-11 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border';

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
  const [scheduling, setScheduling] = useState(false);
  const [scheduled, setScheduled] = useState(false);

  useEffect(() => {
    setScheduled(false);
    if (runId) {
      fetch(`/api/runs/${runId}/schedule`)
        .then((res) => res.json())
        .then((data) => setScheduled(Boolean(data && data.scheduled)))
        .catch(() => {});
    }
  }, [runId]);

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
    <header className="bg-[#181D24] text-white border-b-4 border-[#009645] px-4 md:px-6 py-3 lg:sticky lg:top-0 z-50 shadow-md">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center gap-x-4 gap-y-3">
        {/* Brand */}
        <div className="order-1 flex items-center gap-3 min-w-0 flex-1 lg:flex-none">
          <div className="flex items-center gap-2">
            <CapPill line="DT" code="JB1" label="SG" />
            <h1 className="font-bold tracking-tight text-base min-[360px]:text-lg font-mono-chivo text-white whitespace-nowrap">
              JustBuild<span className="text-[#009645]">Lah</span>
            </h1>
          </div>
          <span className="text-xs px-2 py-0.5 rounded bg-[#2A313C] text-zinc-300 border border-[#334155] hidden md:inline-block lg:hidden 2xl:inline-block whitespace-nowrap">
            LTA MRT Interchange System
          </span>
        </div>

        {/* URL input + run */}
        <form
          noValidate
          className="order-3 w-full flex items-center gap-2 lg:order-2 lg:w-auto lg:flex-1 lg:max-w-xl"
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
            placeholder="Paste a product URL"
            className="min-w-0 flex-1 bg-[#1E232B] border border-[#334155] rounded-lg px-3 max-sm:min-h-11 pointer-coarse:min-h-11 py-1.5 text-sm text-white placeholder-zinc-400 focus:outline-none focus:border-[#005EC4] focus:ring-1 focus:ring-[#005EC4]"
          />
          <button
            type="submit"
            disabled={!canStart}
            data-action="primary-cta"
            className="bg-[#009645] hover:bg-[#007A38] disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 max-sm:min-h-11 pointer-coarse:min-h-11 py-1.5 rounded-lg text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <Play className="w-4 h-4 fill-current" aria-hidden />
            <span>{isRunning ? 'Running' : 'Operate'}</span>
          </button>
        </form>

        {/* Key toggle */}
        <div className="order-2 lg:order-3 flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setShowKeyBar(!showKeyBar)}
            aria-expanded={showKeyBar}
            aria-controls="byo-key-bar"
            aria-label={apiKey ? 'Gemini API key set' : 'BYO Gemini API key'}
            className={`${secondaryAction} ${
              apiKey
                ? 'bg-emerald-950/50 border-emerald-600 text-emerald-300'
                : 'bg-[#1E232B] border-[#334155] text-zinc-300 hover:border-zinc-500'
            }`}
          >
            <Key className="w-4 h-4" aria-hidden />
            <span className="max-[359px]:sr-only">{apiKey ? 'Key set' : 'BYO key'}</span>
          </button>
        </div>

        {/* Run actions */}
        {runId && (
          <div className="order-4 w-full grid grid-cols-2 sm:flex sm:flex-wrap sm:justify-end gap-2 lg:w-auto lg:ml-auto">
            <button
              type="button"
              onClick={handleSchedule}
              disabled={scheduling || scheduled}
              className={`${secondaryAction} ${
                scheduled
                  ? 'bg-emerald-950/60 border-emerald-600 text-emerald-300'
                  : 'bg-[#2A313C] hover:bg-[#334155] border-[#334155] text-zinc-200 disabled:opacity-60'
              }`}
            >
              {scheduled ? <Check className="w-3.5 h-3.5" aria-hidden /> : <CalendarClock className="w-3.5 h-3.5" aria-hidden />}
              <span>
                {scheduled ? 'Scheduled weekly' : scheduling ? 'Scheduling…' : (
                  <>
                    <span className="sm:hidden">Weekly check</span>
                    <span className="hidden sm:inline">Schedule weekly check</span>
                  </>
                )}
              </span>
            </button>
            <a
              href={`/preview/${runId}/`}
              target="_blank"
              rel="noreferrer"
              className={`${secondaryAction} bg-[#005EC4] hover:bg-[#004A9E] border-[#005EC4] text-white`}
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden />
              <span>Preview</span>
            </a>
            <a
              href={`/api/runs/${runId}/download.zip`}
              className={`${secondaryAction} bg-[#2A313C] hover:bg-[#334155] border-[#334155] text-zinc-200`}
              aria-label="Download patch as .zip"
            >
              <Download className="w-3.5 h-3.5 text-[#009645]" aria-hidden />
              <span>.zip</span>
            </a>
            <a
              href={`/api/runs/${runId}/download.diff`}
              className={`${secondaryAction} bg-[#2A313C] hover:bg-[#334155] border-[#334155] text-zinc-200`}
              aria-label="Download patch as .diff"
            >
              <FileDiff className="w-3.5 h-3.5 text-[#009645]" aria-hidden />
              <span>.diff</span>
            </a>
          </div>
        )}
      </div>

      {/* Collapsible BYO Key Bar */}
      {showKeyBar && (
        <div
          id="byo-key-bar"
          className="max-w-7xl mx-auto mt-3 pt-3 border-t border-[#2A313C] flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 text-xs"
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
            className="bg-[#1E232B] border border-[#334155] rounded-lg px-2.5 max-sm:min-h-11 pointer-coarse:min-h-11 py-1 text-white w-full sm:flex-1 sm:max-w-sm placeholder-zinc-500 focus:outline-none focus:border-[#005EC4]"
          />
          <span className="text-zinc-400 text-[11px]">Stored in this tab's sessionStorage only</span>
        </div>
      )}
    </header>
  );
};
