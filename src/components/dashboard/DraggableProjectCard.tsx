'use client';

import React, { useRef } from 'react';
import { useDrag, useDrop } from 'react-dnd';
import Link from 'next/link';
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

  return (
    <div
      ref={ref}
      onClick={onClick}
      className={cn(
        'group cursor-pointer rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 transition-colors hover:border-primary/45 hover:bg-emerald-50/25 dark:hover:bg-emerald-950/20',
        isDragging && 'opacity-50',
      )}
    >
      <div className="flex items-start gap-2">
        <GripVertical className="mt-0.5 h-4 w-4 shrink-0 cursor-grab text-slate-300 dark:text-slate-600 group-hover:text-slate-400" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-primary transition-colors">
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

      <div className="mt-2.5 flex items-center justify-end border-t border-slate-100 dark:border-slate-800/80 pt-2">
        <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-primary/85 group-hover:text-primary">
          Open workspace
          <ChevronRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
        </span>
      </div>
    </div>
  );
};
