import React, { useEffect, useRef, useState } from 'react';
import { STAGES, StageId, StageInfo } from '../hooks/useRunStream';
import { CapPill } from './CapPill';
import { Check, Loader2, Circle, AlertCircle } from 'lucide-react';

interface InterchangeStripProps {
  currentStage: StageId;
  stages: Record<StageId, StageInfo['status']>;
  onSelectStage?: (stage: StageId) => void;
}

const lineHex: Record<StageInfo['line'], string> = {
  NS: '#D42E12',
  EW: '#009645',
  CC: '#FA9E0D',
  DT: '#005EC4',
  TE: '#9D5B25',
};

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
  const currentIndex = Math.max(0, STAGES.findIndex((s) => s.id === currentStage));
  const current = STAGES[currentIndex];
  const [edges, setEdges] = useState({ left: false, right: false });

  // Fade whichever edge hides more stops, so a clipped stop reads as "scroll", not "cut off".
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const update = () => {
      const max = scroller.scrollWidth - scroller.clientWidth;
      setEdges({ left: scroller.scrollLeft > 2, right: max - scroller.scrollLeft > 2 });
    };
    update();
    scroller.addEventListener('scroll', update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(scroller);
    return () => {
      scroller.removeEventListener('scroll', update);
      ro.disconnect();
    };
  }, []);

  const fade = 'transparent 0, #000 28px';
  const mask =
    edges.left && edges.right
      ? `linear-gradient(to right, ${fade}, #000 calc(100% - 28px), transparent 100%)`
      : edges.left
        ? `linear-gradient(to right, ${fade})`
        : edges.right
          ? `linear-gradient(to left, ${fade})`
          : undefined;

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
      {/* Phones: the current stop plus a six-segment line, instead of a strip cut off mid-pill. */}
      <div className="md:hidden px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <CapPill line={current.line} code={current.code} label={current.name} />
            <span className="text-xs text-zinc-300 whitespace-nowrap">{statusText[stages[current.id]]}</span>
          </div>
          <span className="text-xs text-zinc-400 tabular-nums whitespace-nowrap">
            Stop {currentIndex + 1} of {STAGES.length}
          </span>
        </div>
        <ol className="mt-2.5 grid grid-cols-6 gap-1">
          {STAGES.map((s) => {
            const status = stages[s.id];
            const lit = status === 'completed' || status === 'active';
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => onSelectStage?.(s.id)}
                  aria-current={currentStage === s.id ? 'step' : undefined}
                  aria-label={`${s.code} ${s.name}, ${statusText[status]}`}
                  className="w-full h-11 -my-4 flex items-center cursor-pointer"
                >
                  <span
                    className={`block w-full rounded-full transition-colors duration-300 ${currentStage === s.id ? 'h-2' : 'h-1.5'}`}
                    style={{
                      backgroundColor: status === 'error' ? '#F87171' : lit ? lineHex[s.line] : '#334155',
                      opacity: status === 'active' ? 0.7 : 1,
                    }}
                  />
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <div
        ref={scrollerRef}
        className="stage-scroller hidden md:block max-w-7xl mx-auto overflow-x-auto px-4 md:px-6 py-3"
        style={mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined}
      >
        <ol className="flex items-center gap-1.5 w-max min-w-full">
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
                    className="h-[3px] flex-1 min-w-2.5 max-w-10 rounded-full transition-colors duration-300"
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
                    title={s.name}
                    className={`flex items-center gap-1.5 max-sm:min-h-11 pointer-coarse:min-h-11 pl-1 pr-2 py-1 rounded-full border text-xs font-medium transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-[#2A313C] border-[#005EC4] text-white shadow-sm'
                        : 'bg-[#1E232B] border-[#334155] text-zinc-300 hover:border-zinc-500'
                    }`}
                  >
                    <CapPill
                      line={s.line}
                      code={s.code}
                      label={s.name}
                      labelClassName={isCurrent ? '' : 'max-xl:hidden'}
                    />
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
