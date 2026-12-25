'use client';

import React from 'react';
import { cn } from '@/lib/utils';

interface FileTypeBadgeIconProps {
  badge: string;
  className?: string;
}

function getBadgeAccent(badge: string): { stroke: string; labelBg: string; labelText: string } {
  const upper = badge.toUpperCase();
  if (upper === 'PDF') {
    return {
      stroke: 'text-slate-400 dark:text-slate-500',
      labelBg: 'bg-slate-100 border-slate-300 dark:bg-slate-800 dark:border-slate-600',
      labelText: 'text-slate-700 dark:text-slate-200',
    };
  }
  if (upper === 'XLSX' || upper === 'SHEET' || upper === 'CSV') {
    return {
      stroke: 'text-emerald-600/70 dark:text-emerald-400/70',
      labelBg: 'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/60 dark:border-emerald-800',
      labelText: 'text-emerald-700 dark:text-emerald-300',
    };
  }
  if (upper === 'DOC' || upper === 'TXT') {
    return {
      stroke: 'text-blue-600/70 dark:text-blue-400/70',
      labelBg: 'bg-blue-50 border-blue-200 dark:bg-blue-950/60 dark:border-blue-800',
      labelText: 'text-blue-700 dark:text-blue-300',
    };
  }
  if (upper === 'SLIDE' || upper === 'PPTX') {
    return {
      stroke: 'text-amber-600/70 dark:text-amber-400/70',
      labelBg: 'bg-amber-50 border-amber-200 dark:bg-amber-950/60 dark:border-amber-800',
      labelText: 'text-amber-700 dark:text-amber-300',
    };
  }
  if (upper === 'JPG' || upper === 'PNG' || upper === 'IMG' || upper === 'WEBP') {
    return {
      stroke: 'text-teal-600/70 dark:text-teal-400/70',
      labelBg: 'bg-teal-50 border-teal-200 dark:bg-teal-950/60 dark:border-teal-800',
      labelText: 'text-teal-700 dark:text-teal-300',
    };
  }
  return {
    stroke: 'text-slate-400 dark:text-slate-500',
    labelBg: 'bg-slate-100 border-slate-300 dark:bg-slate-800 dark:border-slate-600',
    labelText: 'text-slate-600 dark:text-slate-300',
  };
}

/**
 * Crisp outlined page icon with an inset file-type label (PDF, XLSX, DOC, JPG, EML, etc.),
 * inspired by modern enterprise document registers.
 */
export function FileTypeBadgeIcon({ badge, className }: FileTypeBadgeIconProps) {
  const shortLabel = badge.toUpperCase().slice(0, 5);
  const accent = getBadgeAccent(shortLabel);

  return (
    <div
      className={cn('relative inline-flex h-10 w-8 shrink-0 items-center justify-center select-none', className)}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 32 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn('h-10 w-8', accent.stroke)}
      >
        <path
          d="M5 2.5H20.2L27.5 9.8V35C27.5 36.3807 26.3807 37.5 25 37.5H5C3.61929 37.5 2.5 36.3807 2.5 35V5C2.5 3.61929 3.61929 2.5 5 2.5Z"
          stroke="currentColor"
          strokeWidth="1.5"
          className="fill-white dark:fill-slate-950"
        />
        <path
          d="M20 2.5V8.5C20 9.32843 20.6716 10 21.5 10H27.5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M7.5 15H17.5M7.5 19.5H22.5"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="round"
          opacity="0.45"
        />
      </svg>
      <span
        className={cn(
          'absolute bottom-1.5 left-1/2 -translate-x-1/2 rounded-[3px] border px-1 py-[1px] text-[8px] font-bold tracking-tight leading-none',
          accent.labelBg,
          accent.labelText
        )}
      >
        {shortLabel}
      </span>
    </div>
  );
}
