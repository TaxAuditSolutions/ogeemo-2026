'use client';

import React, { useMemo } from 'react';
import { format } from 'date-fns';
import {
  CheckCircle2,
  Coffee,
  DollarSign,
  LoaderCircle,
  LogIn,
  LogOut,
  MapPin,
  Pause,
  Play,
  Plus,
  Timer,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface ArticulatedShiftTimerProps {
  isClockedIn: boolean;
  isTimerPaused: boolean;
  elapsedSeconds: number;
  pausedSeconds: number;
  shiftStartTime: number | null;
  location: string;
  isBillable: boolean;
  billableRate: number;
  scheduledDurationSeconds?: number | null;
  isSubmitting: boolean;
  onClockIn: () => void;
  onPauseResume: () => void;
  onClockOut: () => void;
  onStampNote?: (milestone: string) => void;
}

const QUICK_MILESTONES = [
  'Arrived on site',
  'Inspection complete',
  'Parts installed',
  'Testing & cleanup',
] as const;

function pad2(value: number): string {
  return String(Math.max(0, Math.floor(value))).padStart(2, '0');
}

function formatCompactDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) return `${h}h ${pad2(m)}m`;
  return `${pad2(m)}:${pad2(s)}`;
}

export function ArticulatedShiftTimer({
  isClockedIn,
  isTimerPaused,
  elapsedSeconds,
  pausedSeconds,
  shiftStartTime,
  location,
  isBillable,
  billableRate,
  scheduledDurationSeconds,
  isSubmitting,
  onClockIn,
  onPauseResume,
  onClockOut,
  onStampNote,
}: ArticulatedShiftTimerProps) {
  const safeElapsed = Math.max(0, Math.floor(elapsedSeconds));
  const safePaused = Math.max(0, Math.floor(pausedSeconds));

  const hours = Math.floor(safeElapsed / 3600);
  const minutes = Math.floor((safeElapsed % 3600) / 60);
  const seconds = safeElapsed % 60;

  // Outer dial: 60-second sweeping arc.
  const outerRadius = 96;
  const outerCircumference = 2 * Math.PI * outerRadius;
  const secondFraction = isClockedIn ? (seconds === 0 && safeElapsed > 0 ? 1 : seconds / 60) : 0;
  const outerDashOffset = outerCircumference * (1 - secondFraction);

  // Inner dial: shift progress against scheduled visit length (or 8h standard day).
  const targetShiftSeconds =
    scheduledDurationSeconds && scheduledDurationSeconds >= 600
      ? scheduledDurationSeconds
      : 8 * 3600;
  const innerRadius = 78;
  const innerCircumference = 2 * Math.PI * innerRadius;
  const shiftFraction = isClockedIn ? Math.min(1, safeElapsed / targetShiftSeconds) : 0;
  const innerDashOffset = innerCircumference * (1 - shiftFraction);

  // Marker dot at the leading edge of the outer sweeping second arc.
  const secondAngleRad = ((secondFraction * 360 - 90) * Math.PI) / 180;
  const markerX = 112 + outerRadius * Math.cos(secondAngleRad);
  const markerY = 112 + outerRadius * Math.sin(secondAngleRad);

  // Precompute 60 precision tick indices around the chronometer bezel.
  const ticks = useMemo(() => {
    return Array.from({ length: 60 }, (_, idx) => {
      const angle = ((idx * 6 - 90) * Math.PI) / 180;
      const isQuarter = idx % 15 === 0;
      const isMajor = idx % 5 === 0;
      const rOut = 108;
      const rIn = isQuarter ? 99.5 : isMajor ? 101.5 : 104;
      return {
        idx,
        isMajor,
        isQuarter,
        x1: 112 + rIn * Math.cos(angle),
        y1: 112 + rIn * Math.sin(angle),
        x2: 112 + rOut * Math.cos(angle),
        y2: 112 + rOut * Math.sin(angle),
      };
    });
  }, []);

  const totalSpanSeconds = Math.max(1, safeElapsed + safePaused);
  const workedPct = isClockedIn ? Math.round((safeElapsed / totalSpanSeconds) * 100) : 0;
  const pausedPct = isClockedIn ? Math.max(0, 100 - workedPct) : 0;

  const estimatedLabor = isBillable && billableRate > 0 ? (safeElapsed / 3600) * billableRate : 0;
  const meetsMinimumLog = safeElapsed >= 60;

  const statusTone = !isClockedIn
    ? {
        label: 'Standby',
        dot: 'bg-slate-400 dark:bg-slate-500',
        badge: 'border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300',
        outerStroke: '#94a3b8',
        innerStroke: '#cbd5e1',
      }
    : isTimerPaused
      ? {
          label: 'On Break',
          dot: 'bg-amber-500',
          badge: 'border-amber-300/80 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300',
          outerStroke: '#d97706',
          innerStroke: '#f59e0b',
        }
      : {
          label: 'Active Shift',
          dot: 'bg-[#0c6b53] dark:bg-emerald-400 animate-pulse',
          badge: 'border-emerald-300/80 dark:border-emerald-800 bg-[#eef5f2] dark:bg-emerald-950/50 text-[#0c6b53] dark:text-emerald-300',
          outerStroke: '#0c6b53',
          innerStroke: '#10b981',
        };

  return (
    <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-gradient-to-b from-slate-50/90 to-white dark:from-slate-900 dark:to-slate-950 p-4 sm:p-5 shadow-inner space-y-5">
      {/* Top Status & Site Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={cn(
            'inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 text-xs font-semibold',
            statusTone.badge,
          )}
        >
          <span className={cn('h-2 w-2 rounded-full', statusTone.dot)} />
          {statusTone.label}
        </span>

        {isClockedIn ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            {meetsMinimumLog ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-[#0c6b53] dark:text-emerald-400" />
                <span className="text-[#0c6b53] dark:text-emerald-400">Ready to log</span>
              </>
            ) : (
              <>
                <Timer className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                <span className="tabular-nums">{60 - safeElapsed}s to 1m min</span>
              </>
            )}
          </span>
        ) : (
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {scheduledDurationSeconds && scheduledDurationSeconds >= 600
              ? `Visit target: ${formatCompactDuration(scheduledDurationSeconds)}`
              : 'Precision Shift Chronometer'}
          </span>
        )}
      </div>

      {/* Articulated Chronometer Dial + Segmented Digital Readout */}
      <div className="flex flex-col items-center justify-center gap-4">
        <div className="relative flex h-56 w-56 items-center justify-center">
          <svg
            viewBox="0 0 224 224"
            className="h-full w-full drop-shadow-[0_1px_2px_rgba(15,23,42,0.06)]"
            aria-hidden="true"
          >
            {/* Outer bezel background */}
            <circle
              cx="112"
              cy="112"
              r="110"
              className="fill-white dark:fill-slate-900 stroke-slate-200/90 dark:stroke-slate-800"
              strokeWidth="1.5"
            />

            {/* 60 articulated tick marks */}
            {ticks.map((t) => {
              const isLit = isClockedIn && t.idx <= seconds && (safeElapsed > 0 || t.idx === 0);
              return (
                <line
                  key={t.idx}
                  x1={t.x1}
                  y1={t.y1}
                  x2={t.x2}
                  y2={t.y2}
                  stroke={isLit ? statusTone.outerStroke : undefined}
                  className={cn(
                    !isLit &&
                      (t.isQuarter
                        ? 'stroke-slate-400 dark:stroke-slate-500'
                        : t.isMajor
                          ? 'stroke-slate-300 dark:stroke-slate-600'
                          : 'stroke-slate-200 dark:stroke-slate-700/80'),
                  )}
                  strokeWidth={t.isQuarter ? 2 : t.isMajor ? 1.5 : 1}
                  strokeLinecap="round"
                />
              );
            })}

            {/* Outer 60-second track */}
            <circle
              cx="112"
              cy="112"
              r={outerRadius}
              fill="none"
              className="stroke-slate-100 dark:stroke-slate-800/80"
              strokeWidth="5"
            />
            {/* Outer 60-second active sweep */}
            <circle
              cx="112"
              cy="112"
              r={outerRadius}
              fill="none"
              stroke={statusTone.outerStroke}
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={outerCircumference}
              strokeDashoffset={outerDashOffset}
              transform="rotate(-90 112 112)"
              className="transition-[stroke-dashoffset] duration-300 ease-linear"
            />

            {/* Inner shift-progress track */}
            <circle
              cx="112"
              cy="112"
              r={innerRadius}
              fill="none"
              className="stroke-slate-100 dark:stroke-slate-800/60"
              strokeWidth="3.5"
              strokeDasharray="3 4"
            />
            {/* Inner shift-progress arc */}
            <circle
              cx="112"
              cy="112"
              r={innerRadius}
              fill="none"
              stroke={statusTone.innerStroke}
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray={innerCircumference}
              strokeDashoffset={innerDashOffset}
              transform="rotate(-90 112 112)"
              opacity={isClockedIn ? 0.75 : 0}
              className="transition-[stroke-dashoffset] duration-500 ease-out"
            />

            {/* Leading sweep indicator dot */}
            {isClockedIn && (
              <circle
                cx={markerX}
                cy={markerY}
                r="4"
                fill={statusTone.outerStroke}
                className="stroke-white dark:stroke-slate-900"
                strokeWidth="1.75"
              />
            )}
          </svg>

          {/* Center Readout Inside Dial */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">
              {isTimerPaused ? 'Work Paused' : 'Worked Time'}
            </span>

            {/* Articulated HH : MM : SS Cells */}
            <div className="mt-1.5 flex items-baseline justify-center gap-0.5 font-mono tabular-nums">
              <div className="flex flex-col items-center">
                <span
                  className={cn(
                    'text-2xl sm:text-[26px] font-bold tracking-tight leading-none',
                    isClockedIn && !isTimerPaused
                      ? 'text-slate-900 dark:text-slate-50'
                      : isTimerPaused
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-slate-400 dark:text-slate-500',
                  )}
                >
                  {pad2(hours)}
                </span>
                <span className="mt-1 text-[9px] font-sans font-semibold uppercase tracking-wider text-slate-400">
                  hrs
                </span>
              </div>

              <span
                className={cn(
                  'mx-0.5 text-xl font-bold leading-none -translate-y-2',
                  isClockedIn && !isTimerPaused
                    ? 'text-[#0c6b53] dark:text-emerald-400 animate-pulse'
                    : 'text-slate-300 dark:text-slate-600',
                )}
              >
                :
              </span>

              <div className="flex flex-col items-center">
                <span
                  className={cn(
                    'text-2xl sm:text-[26px] font-bold tracking-tight leading-none',
                    isClockedIn && !isTimerPaused
                      ? 'text-slate-900 dark:text-slate-50'
                      : isTimerPaused
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-slate-400 dark:text-slate-500',
                  )}
                >
                  {pad2(minutes)}
                </span>
                <span className="mt-1 text-[9px] font-sans font-semibold uppercase tracking-wider text-slate-400">
                  min
                </span>
              </div>

              <span
                className={cn(
                  'mx-0.5 text-xl font-bold leading-none -translate-y-2',
                  isClockedIn && !isTimerPaused
                    ? 'text-[#0c6b53] dark:text-emerald-400 animate-pulse'
                    : 'text-slate-300 dark:text-slate-600',
                )}
              >
                :
              </span>

              <div className="flex flex-col items-center">
                <span
                  className={cn(
                    'text-2xl sm:text-[26px] font-bold tracking-tight leading-none',
                    isClockedIn && !isTimerPaused
                      ? 'text-[#0c6b53] dark:text-emerald-400'
                      : isTimerPaused
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-slate-400 dark:text-slate-500',
                  )}
                >
                  {pad2(seconds)}
                </span>
                <span className="mt-1 text-[9px] font-sans font-semibold uppercase tracking-wider text-slate-400">
                  sec
                </span>
              </div>
            </div>

            {isClockedIn && location && (
              <p className="mt-2.5 flex max-w-[138px] items-center justify-center gap-1 truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <MapPin className="h-3 w-3 shrink-0 text-[#0c6b53] dark:text-emerald-400" />
                <span className="truncate">{location}</span>
              </p>
            )}
          </div>
        </div>

        {/* Articulated Telemetry Strip */}
        <div className="grid w-full grid-cols-3 gap-2">
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/70 px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Started
            </p>
            <p className="mt-0.5 text-xs sm:text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-100">
              {isClockedIn && shiftStartTime ? format(new Date(shiftStartTime), 'h:mm a') : '—'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/70 px-3 py-2">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              <Coffee className="h-3 w-3 text-amber-500" />
              Breaks
            </p>
            <p
              className={cn(
                'mt-0.5 text-xs sm:text-sm font-semibold font-mono tabular-nums',
                isTimerPaused
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-800 dark:text-slate-100',
              )}
            >
              {isClockedIn ? formatCompactDuration(safePaused) : '00:00'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/70 px-3 py-2">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              <DollarSign className="h-3 w-3 text-[#0c6b53] dark:text-emerald-400" />
              {isBillable ? 'Est. Labor' : 'Billing'}
            </p>
            <p className="mt-0.5 text-xs sm:text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-100 truncate">
              {!isBillable
                ? 'Non-billable'
                : isClockedIn
                  ? `$${estimatedLabor.toFixed(2)}`
                  : `$${billableRate}/hr`}
            </p>
          </div>
        </div>

        {/* Articulated Worked vs Break Timeline Bar (shown while clocked in) */}
        {isClockedIn && (
          <div className="w-full space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span className="font-medium tabular-nums">Worked {workedPct}%</span>
              {safePaused > 0 && (
                <span className="font-medium text-amber-700 dark:text-amber-400 tabular-nums">
                  Paused {pausedPct}%
                </span>
              )}
            </div>
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
              <div
                className="h-full bg-[#0c6b53] dark:bg-emerald-500 transition-all duration-500"
                style={{ width: `${workedPct}%` }}
              />
              {pausedPct > 0 && (
                <div
                  className="h-full bg-amber-400 dark:bg-amber-500 transition-all duration-500"
                  style={{ width: `${pausedPct}%` }}
                />
              )}
            </div>
          </div>
        )}

        {/* Quick Field Note Timestamps while clocked in */}
        {isClockedIn && onStampNote && (
          <div className="w-full space-y-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Quick timestamp log
            </p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_MILESTONES.map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => onStampNote(label)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 transition-colors hover:border-[#0c6b53]/50 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30 hover:text-[#0c6b53] dark:hover:text-emerald-300"
                >
                  <Plus className="h-3 w-3 text-[#0c6b53] dark:text-emerald-400" />
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Tactile Primary Action Controls */}
      <div className="grid grid-cols-2 gap-3 pt-1">
        {!isClockedIn ? (
          <Button
            type="button"
            size="lg"
            className="col-span-2 h-13 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white text-base font-semibold shadow-sm"
            onClick={onClockIn}
          >
            <LogIn className="mr-2 h-5 w-5" />
            Clock In
          </Button>
        ) : (
          <>
            <Button
              type="button"
              size="lg"
              variant="outline"
              className={cn(
                'h-13 rounded-xl border-2 font-semibold',
                isTimerPaused
                  ? 'border-amber-400 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-700',
              )}
              onClick={onPauseResume}
            >
              {isTimerPaused ? (
                <>
                  <Play className="mr-2 h-4 w-4" />
                  Resume Work
                </>
              ) : (
                <>
                  <Pause className="mr-2 h-4 w-4" />
                  Pause Break
                </>
              )}
            </Button>
            <Button
              type="button"
              size="lg"
              variant="destructive"
              className="h-13 rounded-xl font-semibold shadow-sm"
              onClick={onClockOut}
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <LogOut className="mr-2 h-4 w-4" />
              )}
              Clock Out
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
