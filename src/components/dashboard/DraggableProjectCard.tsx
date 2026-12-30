'use client';

import React, { useRef } from 'react';
import { useDrag, useDrop } from 'react-dnd';
import Link from 'next/link';
import { GripVertical, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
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
  clientName?: string;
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
      title={project.name}
      className={cn(
        'group flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0c6b53]/40 hover:bg-emerald-50/25 dark:hover:bg-emerald-950/15 hover:shadow-[0_6px_16px_-10px_rgba(15,23,42,0.16)]',
        isDragging && 'opacity-50',
      )}
    >
      <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab text-slate-300 dark:text-slate-600 transition-colors group-hover:text-slate-400" />
      <p className="min-w-0 flex-1 truncate text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100 transition-colors group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300">
        {project.name}
      </p>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Actions for ${project.name}`}
            className="h-6 w-6 shrink-0 rounded-md text-slate-400 opacity-70 transition-opacity group-hover:opacity-100 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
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
  );
};
