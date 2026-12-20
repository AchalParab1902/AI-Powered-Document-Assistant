import { useEffect, useId, useRef, useState } from 'react';

const HEIGHT = 210;
const TOP = 12;
const BOTTOM = 24; // room for the dates
const LEFT = 28; // room for the numbers
const MAX_BAR = 24;

// "2026-12-20" is a calendar day, not a moment, so it must not move with the time zone.
const dayLabel = (day, options) => new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { timeZone: 'UTC', ...options });

// Round steps for the axis: 1, 2, 5, 10, 20, 50 ... with at most 4 of them.
function axisTicks(max) {
  let step = 1;
  while (max / step > 4) step *= String(step).startsWith('2') ? 2.5 : 2;
  const top = Math.max(1, Math.ceil(max / step)) * step;
  return Array.from({ length: top / step + 1 }, (_, i) => i * step);
}

// A bar with rounded top corners, standing on the baseline.
function barPath(x, y, width, height) {
  const r = Math.min(4, width / 2, height);
  return `M${x},${y + height}V${y + r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${y + height}Z`;
}

// One bar per day, drawn without a chart library. Pointing at a day, or moving
// with the arrow keys, shows its number. The same data is in a table for
// screen readers.
// data: [{ date: '2026-12-20', value }]. unit: 'question', used as "3 questions".
export default function DailyChart({ data, unit, label }) {
  const rootRef = useRef(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState(null);
  const tableId = useId();

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(rootRef.current);
    return () => observer.disconnect();
  }, []);

  const ticks = axisTicks(Math.max(...data.map((d) => d.value)));
  const plotHeight = HEIGHT - TOP - BOTTOM;
  const y = (value) => TOP + plotHeight - (value / ticks.at(-1)) * plotHeight;
  const band = Math.max(0, (width - LEFT) / data.length);
  const barWidth = Math.max(1, Math.min(MAX_BAR, band - 2));
  const center = (i) => LEFT + band * (i + 0.5);
  // About one date every 70 pixels, counted back from today.
  const every = Math.max(1, Math.ceil(70 / (band || 1)));
  const unitFor = (value) => (value === 1 ? unit : `${unit}s`);

  function handleKey(e) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step) {
      e.preventDefault();
      setActive((i) => Math.min(data.length - 1, Math.max(0, (i ?? data.length) + step)));
    } else if (e.key === 'Escape') setActive(null);
  }

  return (
    <div ref={rootRef} className="relative" style={{ height: HEIGHT }}>
      {width > 0 && (
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={`${label}. Use the left and right arrow keys to read each day.`}
          aria-describedby={tableId}
          tabIndex={0}
          className="block rounded-lg"
          onKeyDown={handleKey}
          onBlur={() => setActive(null)}
          onPointerMove={(e) => {
            const i = Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left - LEFT) / band);
            setActive(i >= 0 && i < data.length ? i : null);
          }}
          onPointerLeave={() => setActive(null)}
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={LEFT} x2={width} y1={y(tick) + 0.5} y2={y(tick) + 0.5} className={tick === 0 ? 'stroke-ink-300' : 'stroke-ink-100'} shapeRendering="crispEdges" />
              <text x={LEFT - 8} y={y(tick)} dy="0.32em" textAnchor="end" className="fill-ink-500 text-[11px] tabular-nums">
                {tick.toLocaleString()}
              </text>
            </g>
          ))}
          {active !== null && <rect x={LEFT + band * active} y={TOP} width={band} height={plotHeight} className="fill-ink-100" />}
          {data.map(({ date, value }, i) => (
            <g key={date}>
              {value > 0 && <path d={barPath(center(i) - barWidth / 2, y(value), barWidth, y(0) - y(value))} className="fill-chart" opacity={active === null || active === i ? 1 : 0.55} />}
              {(data.length - 1 - i) % every === 0 && center(i) > LEFT + 14 && (
                <text x={Math.min(center(i), width - 20)} y={HEIGHT - 6} textAnchor="middle" className="fill-ink-500 text-[11px]">
                  {dayLabel(date, { day: 'numeric', month: 'short' })}
                </text>
              )}
            </g>
          ))}
        </svg>
      )}

      {active !== null && (
        <div
          className="absolute top-0 z-10 px-2.5 py-1.5 rounded-lg bg-surface border border-ink-200 shadow-raised text-xs whitespace-nowrap pointer-events-none -translate-x-1/2"
          style={{ left: Math.min(width - 60, Math.max(60, center(active))) }}
          role="status"
        >
          <span className="font-semibold text-ink-900 tabular-nums">{data[active].value.toLocaleString()}</span> <span className="text-ink-600">{unitFor(data[active].value)}</span>
          <span className="block text-ink-500">{dayLabel(data[active].date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
        </div>
      )}

      {/* In a div, because tables ignore the 1 pixel size of sr-only. */}
      <div className="sr-only">
        <table id={tableId}>
          <caption>{label}</caption>
          <tbody>
            {data
              .filter((d) => d.value > 0)
              .map((d) => (
                <tr key={d.date}>
                  <th scope="row">{dayLabel(d.date, { day: 'numeric', month: 'long' })}</th>
                  <td>
                    {d.value} {unitFor(d.value)}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
