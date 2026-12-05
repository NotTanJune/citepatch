import React from 'react';

export type MrtLine = 'NS' | 'EW' | 'CC' | 'DT' | 'TE';

interface CapPillProps {
  line: MrtLine;
  code: string;
  label: string;
  className?: string;
  /** Classes for the label half, e.g. to hide it at some breakpoints. */
  labelClassName?: string;
}

const lineColors: Record<MrtLine, { dark: string; bg: string; text: string }> = {
  NS: { dark: '#B5260E', bg: '#D42E12', text: '#FFFFFF' },
  EW: { dark: '#007A38', bg: '#009645', text: '#FFFFFF' },
  CC: { dark: '#C87C06', bg: '#FA9E0D', text: '#181D24' },
  DT: { dark: '#004A9E', bg: '#005EC4', text: '#FFFFFF' },
  TE: { dark: '#7A451C', bg: '#9D5B25', text: '#FFFFFF' },
};

/*
 * Both halves stretch to the pill's fixed height and centre their own text,
 * so the smaller mono code half never leaves a gap above or below it.
 * The pill's background is the code colour, which hides any sub-pixel seam
 * where the two halves meet.
 */
export const CapPill: React.FC<CapPillProps> = ({ line, code, label, className = '', labelClassName = '' }) => {
  const cfg = lineColors[line] || lineColors.NS;

  return (
    <span
      data-cap-pill
      className={`inline-flex shrink-0 items-stretch h-[22px] whitespace-nowrap rounded-full overflow-hidden isolate font-bold leading-none tabular-nums ${className}`}
      style={{ backgroundColor: cfg.dark }}
    >
      <span className="flex items-center px-2 font-mono-chivo text-[10px] text-white">
        {code}
      </span>
      <span
        className={`flex items-center pl-2 pr-2.5 text-[11px] tracking-[0.02em] ${labelClassName}`}
        style={{ backgroundColor: cfg.bg, color: cfg.text }}
      >
        {label}
      </span>
    </span>
  );
};
