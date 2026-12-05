import React, { useEffect, useRef } from 'react';
import { STAGES, StageId, StageInfo } from '../hooks/useRunStream';
import { CapPill } from './CapPill';
import { Check, Loader2, Circle, AlertCircle } from 'lucide-react';

interface InterchangeStripProps {
  currentStage: StageId;
  stages: Record<StageId, StageInfo['status']>;
  onSelectStage?: (stage: StageId) => void;
}

const statusText: Record<StageInfo['status'], string> = {
  pending: 'pending',
  active: 'running',
  completed: 'done',
  error: 'failed',
};

export const InterchangeStrip: React.FC<InterchangeStripProps> = ({
  currentStage,
  stages,
  onSelectStage,
}) => {
  const scrollerRef = useRef<HTMLDivElement>(null);

  // Keep the current stop visible when the strip scrolls on narrow screens.
  useEffect(() => {
    const scroller = scrollerRef.current;
    const el = scroller?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!scroller || !el) return;
    if (scroller.scrollWidth <= scroller.clientWidth) return;
    const left = el.offsetLeft - (scroller.clientWidth - el.offsetWidth) / 2;
    scroller.scrollTo({ left, behavior: 'smooth' });
  }, [currentStage]);

  return (
    <nav aria-label="Pipeline stages" className="bg-[#181D24] border-b border-[#2A313C]">
      <div ref={scrollerRef} className="stage-scroller max-w-7xl mx-auto overflow-x-auto px-4 md:px-6 py-3">
        <ol className="flex items-center gap-2 w-max min-w-full">
          {STAGES.map((s, idx) => {
            const status = stages[s.id];
            const isCurrent = currentStage === s.id;

            let statusIcon = <Circle className="w-3.5 h-3.5 text-zinc-500" aria-hidden />;
            if (status === 'completed') {
              statusIcon = <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden />;
            } else if (status === 'active') {
              statusIcon = <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin motion-reduce:animate-none" aria-hidden />;
            } else if (status === 'error') {
              statusIcon = <AlertCircle className="w-3.5 h-3.5 text-rose-400" aria-hidden />;
            }

            return (
              <React.Fragment key={s.id}>
                {idx > 0 && (
                  <li
                    aria-hidden
                    className="h-[3px] flex-1 min-w-3 max-w-8 transition-colors duration-300"
                    style={{
                      backgroundColor:
                        status === 'completed' || status === 'active' ? '#009645' : '#334155',
                    }}
                  />
                )}
                <li className="shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectStage?.(s.id)}
                    aria-current={isCurrent ? 'step' : undefined}
                    aria-label={`${s.code} ${s.name}, ${statusText[status]}`}
                    className={`flex items-center gap-1.5 min-h-11 md:min-h-0 px-2.5 py-1 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-[#2A313C] border-[#005EC4] text-white shadow-sm'
                        : 'bg-[#1E232B] border-[#334155] text-zinc-300 hover:border-zinc-500'
                    }`}
                  >
                    <CapPill line={s.line} code={s.code} label={s.name} />
                    {statusIcon}
                  </button>
                </li>
              </React.Fragment>
            );
          })}
        </ol>
      </div>
    </nav>
  );
};
