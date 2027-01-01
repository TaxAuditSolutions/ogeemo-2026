'use client';

import React, { useRef } from 'react';
import { useDrag, useDrop } from 'react-dnd';
import { ExternalLink, GripVertical } from 'lucide-react';
import { cn } from '@/lib/utils';
import { type GoogleApp } from '@/lib/google-apps';

interface DraggableAppButtonProps {
  app: GoogleApp;
  index: number;
  moveApp: (dragIndex: number, hoverIndex: number) => void;
  draggable?: boolean;
}

interface DragItem {
  index: number;
}

export const DraggableAppButton = ({
  app,
  index,
  moveApp,
  draggable = true,
}: DraggableAppButtonProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const Icon = app.icon;

  const [{ isDragging }, drag] = useDrag({
    type: 'APP_BUTTON',
    canDrag: draggable,
    item: () => ({ index }),
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
  });

  const [, drop] = useDrop({
    accept: 'APP_BUTTON',
    canDrop: () => draggable,
    hover(item: DragItem) {
      if (!ref.current || !draggable) return;

      const dragIndex = item.index;
      const hoverIndex = index;

      if (dragIndex === hoverIndex) return;

      moveApp(dragIndex, hoverIndex);
      item.index = hoverIndex;
    },
  });

  if (draggable) {
    drag(drop(ref));
  }

  return (
    <div
      ref={ref}
      className={cn(
        'google-app-chip-host group select-none',
        draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
        isDragging && 'opacity-45'
      )}
    >
      <a
        href={app.href}
        target="_blank"
        rel="noopener noreferrer"
        title={`Open ${app.name} in a new tab`}
        className="action-chip google-app-chip"
      >
        <GripVertical
          className={cn(
            'h-3.5 w-3.5 shrink-0 transition-colors',
            draggable
              ? 'text-slate-500/70 group-hover:text-[#0c6b53] dark:text-slate-400/70 dark:group-hover:text-emerald-300'
              : 'opacity-25 text-slate-400'
          )}
          aria-hidden="true"
        />
        <span className="google-chip-badge">
          <Icon className="h-[20px] w-[20px] shrink-0" />
        </span>
        <span className="google-chip-label text-left">{app.name}</span>
        <ExternalLink
          className="h-3.5 w-3.5 shrink-0 text-slate-500/75 transition-colors group-hover:text-[#0c6b53] dark:text-slate-400 dark:group-hover:text-emerald-300"
          aria-hidden="true"
        />
      </a>
    </div>
  );
};
