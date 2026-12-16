import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';

export const EASE_SMOOTH: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function AmbientBackdrop() {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
      <div
        className="aurora-orb-1 absolute -top-28 -left-24 h-[420px] w-[420px] rounded-full opacity-35 blur-[110px]"
        style={{ background: 'radial-gradient(circle, #c7d2fe 0%, transparent 72%)' }}
      />
      <div
        className="aurora-orb-2 absolute -bottom-32 -right-24 h-[460px] w-[460px] rounded-full opacity-30 blur-[120px]"
        style={{ background: 'radial-gradient(circle, #ddd6fe 0%, transparent 72%)' }}
      />
    </div>
  );
}

export function AnimatedCounter({ value, prefix = '' }: { value: number; prefix?: string }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let frame = 0;
    const startVal = display;
    const diff = value - startVal;
    const duration = 650;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      setDisplay(Math.round(startVal + diff * eased));
      if (elapsed < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return (
    <span>
      {prefix}
      {display.toLocaleString('en-IN')}
    </span>
  );
}

export function MiniGradientBars({ values }: { values: Array<{ label: string; pct: number }> }) {
  return (
    <div className="flex h-16 items-end justify-between gap-2 pt-2">
      {values.map((item, idx) => (
        <div key={item.label} className="flex flex-1 flex-col items-center gap-1">
          <div className="relative flex h-12 w-full items-end overflow-hidden rounded-lg bg-[#F1F2F9]">
            <motion.div
              initial={{ height: 0 }}
              animate={{ height: `${Math.max(18, Math.min(100, item.pct))}%` }}
              transition={{ duration: 0.7, delay: idx * 0.06, ease: EASE_SMOOTH }}
              className="w-full rounded-t-lg"
              style={{
                background:
                  idx === values.length - 1
                    ? 'linear-gradient(180deg, #5B4DF7 0%, #3E33C7 100%)'
                    : 'linear-gradient(180deg, #9C93FF 0%, #C6C1FF 100%)',
              }}
            />
          </div>
          <span className="text-[10px] font-medium text-slate-400">{item.label}</span>
        </div>
      ))}
    </div>
  );
}

export function MiniDotSparkline({ points }: { points: number[] }) {
  const w = 180;
  const h = 56;
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const range = Math.max(1, max - min);

  const coords = points.map((p, i) => {
    const x = 10 + (i / Math.max(1, points.length - 1)) * (w - 20);
    const y = h - 10 - ((p - min) / range) * (h - 22);
    return { x, y };
  });

  const pathD = coords
    .map((c, i) => (i === 0 ? `M ${c.x} ${c.y}` : `L ${c.x} ${c.y}`))
    .join(' ');

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-14 w-full overflow-visible">
      <motion.path
        d={pathD}
        fill="none"
        stroke="#5B4DF7"
        strokeWidth="2.2"
        strokeLinecap="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.9, ease: EASE_SMOOTH }}
      />
      {coords.map((c, i) => (
        <motion.circle
          key={i}
          cx={c.x}
          cy={c.y}
          r="3.2"
          fill="#ffffff"
          stroke="#5B4DF7"
          strokeWidth="2"
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.35 + i * 0.06 }}
        />
      ))}
    </svg>
  );
}
