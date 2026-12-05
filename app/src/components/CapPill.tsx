import React from 'react';

export type MrtLine = 'NS' | 'EW' | 'CC' | 'DT' | 'TE';

interface CapPillProps {
  line: MrtLine;
  code: string;
  label: string;
  className?: string;
}

const lineColors: Record<MrtLine, { dark: string; bg: string; text: string; border: string }> = {
  NS: { dark: '#B5260E', bg: '#D42E12', text: '#FFFFFF', border: '#B5260E' },
  EW: { dark: '#007A38', bg: '#009645', text: '#FFFFFF', border: '#007A38' },
  CC: { dark: '#C87C06', bg: '#FA9E0D', text: '#181D24', border: '#C87C06' },
  DT: { dark: '#004A9E', bg: '#005EC4', text: '#FFFFFF', border: '#004A9E' },
  TE: { dark: '#7A451C', bg: '#9D5B25', text: '#FFFFFF', border: '#7A451C' },
};

export const CapPill: React.FC<CapPillProps> = ({ line, code, label, className = '' }) => {
  const cfg = lineColors[line] || lineColors.NS;

  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full overflow-hidden border font-bold text-[11px] tracking-[0.02em] tabular-nums shadow-xs ${className}`}
      style={{ borderColor: cfg.border }}
    >
      <span
        className="px-1.5 py-0.5 text-white font-mono-chivo text-[10px]"
        style={{ backgroundColor: cfg.dark }}
      >
        {code}
      </span>
      <span
        className="px-2 py-0.5"
        style={{ backgroundColor: cfg.bg, color: cfg.text }}
      >
        {label}
      </span>
    </span>
  );
};
