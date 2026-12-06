import React, { useState } from 'react';

export interface AnalyticsPoint {
  label: string;
  masked: number;
  unmasked: number;
  verified: number;
  unverified: number;
  reviewRequired?: number;
  livenessPass?: number;
  latencyMs?: number;
}

interface MaskComplianceChartProps {
  data: AnalyticsPoint[];
  title: string;
  subtitle: string;
}

export const MaskComplianceChart: React.FC<MaskComplianceChartProps> = ({
  data,
  title,
  subtitle,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxTotal = Math.max(...data.map((d) => d.masked + d.unmasked), 1);

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <h3 className="text-sm font-semibold text-[#142B49] font-display">{title}</h3>
          <p className="text-xs text-[#64748B] mt-0.5">{subtitle}</p>
        </div>
        <div className="flex items-center gap-4 text-xs text-[#4A5B6E]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#16A6A1]" />
            Masked
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#CBD5E1]" />
            No Mask
          </span>
        </div>
      </div>

      <div className="relative h-48 flex items-end gap-3 pt-6 pb-2 border-b border-[#E2E8F0]">
        {data.map((item, idx) => {
          const total = item.masked + item.unmasked;
          const maskedPct = (item.masked / maxTotal) * 100;
          const unmaskedPct = (item.unmasked / maxTotal) * 100;
          const isHovered = hoveredIdx === idx;

          return (
            <div
              key={item.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="relative flex-1 h-full flex flex-col justify-end items-center"
            >
              {isHovered && (
                <div className="absolute -top-2 left-1/2 -translate-x-1/2 -translate-y-full z-20 bg-[#142B49] text-white rounded-md px-2.5 py-1.5 text-[11px] font-mono tabular-nums whitespace-nowrap shadow-lg pointer-events-none">
                  <div className="font-semibold">
                    {item.label} · {total} total
                  </div>
                  <div className="text-[#5EEAD4]">Masked: {item.masked}</div>
                  <div className="text-[#CBD8E8]">No Mask: {item.unmasked}</div>
                </div>
              )}

              <div className="w-full max-w-[42px] h-full flex flex-col justify-end gap-0.5">
                <div
                  style={{ height: `${Math.max(unmaskedPct, 2)}%` }}
                  className={`w-full rounded-t-sm transition-colors ${
                    isHovered ? 'bg-[#94A3B8]' : 'bg-[#CBD5E1]'
                  }`}
                />
                <div
                  style={{ height: `${Math.max(maskedPct, 3)}%` }}
                  className={`w-full rounded-b-sm transition-colors ${
                    isHovered ? 'bg-[#128985]' : 'bg-[#16A6A1]'
                  }`}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-3 pt-2.5">
        {data.map((item) => (
          <div
            key={item.label}
            className="flex-1 text-center text-[11px] font-mono text-[#64748B] tabular-nums truncate"
          >
            {item.label}
          </div>
        ))}
      </div>
    </div>
  );
};

interface VerificationTrendChartProps {
  data: AnalyticsPoint[];
  title: string;
  subtitle: string;
}

export const VerificationTrendChart: React.FC<VerificationTrendChartProps> = ({
  data,
  title,
  subtitle,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const width = 560;
  const height = 176;
  const padX = 20;
  const padY = 16;

  const maxVal = Math.max(
    ...data.map((d) => Math.max(d.verified, d.unverified, d.reviewRequired || 0)),
    10
  );

  const getCoords = (val: number, idx: number) => {
    const x =
      data.length === 1
        ? width / 2
        : padX + (idx / (data.length - 1)) * (width - padX * 2);
    const y = height - padY - (val / maxVal) * (height - padY * 2);
    return { x, y };
  };

  const verifiedPoints = data.map((d, i) => getCoords(d.verified, i));
  const reviewPoints = data.map((d, i) => getCoords(d.reviewRequired || 0, i));
  const unverifiedPoints = data.map((d, i) => getCoords(d.unverified, i));

  const buildPolyline = (pts: Array<{ x: number; y: number }>) =>
    pts.map((p) => `${p.x},${p.y}`).join(' ');

  const areaPath =
    verifiedPoints.length > 0
      ? `M ${verifiedPoints[0].x},${height - padY} ` +
        verifiedPoints.map((p) => `L ${p.x},${p.y}`).join(' ') +
        ` L ${verifiedPoints[verifiedPoints.length - 1].x},${height - padY} Z`
      : '';

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="text-sm font-semibold text-[#142B49] font-display">{title}</h3>
          <p className="text-xs text-[#64748B] mt-0.5">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-[#4A5B6E]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-[#16A6A1] inline-block" />
            Verified
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-amber-500 inline-block" />
            Review Req
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-rose-600 inline-block" />
            Not Verified
          </span>
        </div>
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-44 overflow-visible"
          role="img"
          aria-label={title}
        >
          <defs>
            <linearGradient id="identraTealArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#16A6A1" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#16A6A1" stopOpacity="0" />
            </linearGradient>
          </defs>

          {[0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = height - padY - ratio * (height - padY * 2);
            return (
              <line
                key={ratio}
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="#E2E8F0"
                strokeDasharray="3 3"
              />
            );
          })}

          {areaPath && <path d={areaPath} fill="url(#identraTealArea)" />}

          <polyline
            fill="none"
            stroke="#16A6A1"
            strokeWidth="2.4"
            points={buildPolyline(verifiedPoints)}
          />
          <polyline
            fill="none"
            stroke="#D97706"
            strokeWidth="1.8"
            points={buildPolyline(reviewPoints)}
          />
          <polyline
            fill="none"
            stroke="#E11D48"
            strokeWidth="1.8"
            strokeDasharray="4 3"
            points={buildPolyline(unverifiedPoints)}
          />

          {data.map((d, idx) => {
            const vp = verifiedPoints[idx];
            const up = unverifiedPoints[idx];
            const isHovered = hoveredIdx === idx;
            return (
              <g
                key={d.label}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <rect x={vp.x - 18} y={0} width={36} height={height} fill="transparent" />
                <circle
                  cx={vp.x}
                  cy={vp.y}
                  r={isHovered ? 5 : 3.5}
                  fill="#16A6A1"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
                <circle
                  cx={up.x}
                  cy={up.y}
                  r={isHovered ? 4.5 : 3}
                  fill="#E11D48"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
              </g>
            );
          })}
        </svg>

        {hoveredIdx !== null && data[hoveredIdx] && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-[#EAF4FF] border border-[#C7E0FA] rounded-md text-xs font-mono tabular-nums">
            <span className="text-[#142B49] font-semibold">{data[hoveredIdx].label}</span>
            <span className="text-[#0F766E]">Verified: {data[hoveredIdx].verified}</span>
            <span className="text-amber-700">
              Review: {data[hoveredIdx].reviewRequired ?? 0}
            </span>
            <span className="text-rose-700">Not Verified: {data[hoveredIdx].unverified}</span>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0] mt-2">
        {data.map((d) => (
          <span key={d.label} className="text-[11px] font-mono text-[#64748B] tabular-nums">
            {d.label}
          </span>
        ))}
      </div>
    </div>
  );
};
