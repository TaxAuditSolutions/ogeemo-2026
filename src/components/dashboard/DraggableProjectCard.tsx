'use client';

import React, { useRef } from 'react';
import { useDrag, useDrop } from 'react-dnd';
import Link from 'next/link';
import { format, isBefore, startOfDay } from 'date-fns';
import { ChevronRight, GripVertical, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { type Project } from '@/types/calendar-types';
import { cn } from '@/lib/utils';
import { getProjectPath } from '@/lib/project-url';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { Button } from '../ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';

export const ItemTypes = {
  PROJECT_CARD: 'project_card',
};

interface DraggableProjectCardProps {
  project: Project;
  clientName: string;
  index: number;
  status: Project['status'];
  moveCard: (dragIndex: number, hoverIndex: number, sourceStatus: Project['status']) => void;
  onClick: () => void;
  onEdit?: (project: Project) => void;
  onDelete?: (project: Project) => void;
}

interface DragItem {
  index: number;
  id: string;
  status: Project['status'];
  type: string;
}

function parseProjectDate(value?: Date | string | null): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export const DraggableProjectCard = ({
  project,
  clientName,
  index,
  status,
  moveCard,
  onClick,
  onEdit,
  onDelete,
}: DraggableProjectCardProps) => {
  const ref = useRef<HTMLDivElement>(null);

  const [{ isDragging }, drag] = useDrag({
    type: ItemTypes.PROJECT_CARD,
    item: () => ({ id: project.id, index, status }),
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
  });

  const [, drop] = useDrop({
    accept: ItemTypes.PROJECT_CARD,
    hover(item: DragItem) {
      if (!ref.current || item.id === project.id) {
        return;
      }
      if (item.status === status) {
        moveCard(item.index, index, status);
        item.index = index;
      }
    },
  });

  drag(drop(ref));

  const projectHref = getProjectPath(project);
  const targetDate = parseProjectDate(project.endDate);
  const isOverdue = Boolean(
    targetDate && status !== 'completed' && isBefore(startOfDay(targetDate), startOfDay(new Date())),
  );

  return (
    <div
      ref={ref}
      onClick={onClick}
      className={cn(
        'group cursor-pointer rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0c6b53]/40 hover:shadow-[0_8px_20px_-10px_rgba(15,23,42,0.14)]',
        isDragging && 'opacity-50',
      )}
    >
      <div className="flex items-start gap-2.5">
        <GripVertical className="mt-1 h-4 w-4 shrink-0 cursor-grab text-slate-300 dark:text-slate-600 group-hover:text-slate-400" />
        <OgeemoIcon name="projects" framed={false} className="mt-0.5 h-8 w-8 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-semibold leading-snug text-slate-900 dark:text-slate-100 group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300 transition-colors">
            {project.name}
          </p>
          <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
            {clientName}
          </p>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Actions for ${project.name}`}
              className="h-7 w-7 shrink-0 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              onClick={(e) => e.stopPropagation()}
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52" onClick={(e) => e.stopPropagation()}>
            <DropdownMenuItem asChild>
              <Link href={projectHref}>
                <OgeemoIcon name="projects" framed={false} className="mr-2 h-4 w-4 shrink-0" />
                Open Project Workspace
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href={`${projectHref}?tab=tasks`}>
                <OgeemoIcon name="to-do-list" framed={false} className="mr-2 h-4 w-4 shrink-0" />
                Tasks &amp; assignments
              </Link>
            </DropdownMenuItem>
            {onEdit && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => onEdit(project)}>
                  <Pencil className="mr-2 h-4 w-4" /> Edit Project Details
                </DropdownMenuItem>
              </>
            )}
            {onDelete && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => onDelete(project)}
                  className="text-destructive focus:text-destructive"
                >
                  <Trash2 className="mr-2 h-4 w-4" /> Delete Project
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800/80 pt-2.5">
        <div className="min-w-0 text-xs tabular-nums">
          {targetDate ? (
            <span className={cn(isOverdue ? 'font-semibold text-rose-700 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400')}>
              {format(targetDate, 'MMM d, yyyy')}
              {isOverdue ? ' · Overdue' : ''}
            </span>
          ) : (
            <span className="text-slate-400 dark:text-slate-500">No target date</span>
          )}
        </div>
        <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-[#0c6b53] dark:text-emerald-400">
          Open
          <ChevronRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
        </span>
      </div>
    </div>
  );
};
