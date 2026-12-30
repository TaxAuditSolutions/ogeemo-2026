
'use client';

import React, { useRef } from 'react';
import { useDrag, useDrop } from 'react-dnd';
import {
  MoreHorizontal,
  Edit,
  Trash2,
  Archive,
  Calendar as CalendarIcon,
  CheckCircle,
  ListTodo,
  GripVertical,
} from 'lucide-react';
import { type Event as TaskEvent } from '@/types/calendar-types';
import { cn } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { Button } from '../ui/button';
import { useRouter } from 'next/navigation';

interface TaskCardProps {
  task: TaskEvent;
  onMoveCard: (dragId: string, hoverId: string) => void;
  onEdit: (task: TaskEvent) => void;
  onTaskDelete: (taskId: string) => void;
  onToggleComplete: (taskId: string) => void;
  onArchive: (task: TaskEvent) => void;
  onMakeProject: (task: TaskEvent) => void;
  onSchedule?: (task: TaskEvent) => void;
  onAddToTodoList: (task: TaskEvent) => void;
  /** When given, the card's menu offers Move to Trash (the To-Do List has a trash bin). */
  onTrash?: (task: TaskEvent) => void;
}

export function TaskCard({
  task,
  onMoveCard,
  onEdit,
  onTaskDelete,
  onToggleComplete,
  onArchive,
  onMakeProject,
  onSchedule,
  onAddToTodoList,
  onTrash,
}: TaskCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const [{ isDragging }, drag] = useDrag({
    type: 'task',
    item: task,
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
  });

  const [, drop] = useDrop({
    accept: 'task',
    hover(item: TaskEvent) {
      if (!ref.current || item.id === task.id) return;
      onMoveCard(item.id, task.id);
    },
  });

  drag(drop(ref));

  const handleEditClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onEdit(task);
  };

  const handleScheduleClick = () => {
    if (onSchedule) {
      onSchedule(task);
    } else {
      router.push(`/event-manager?eventId=${task.id}`);
    }
  };

  const isCompleted = task.status === 'done';

  return (
    <div
      ref={ref}
      style={{ opacity: isDragging ? 0.5 : 1 }}
      className={cn(
        'group rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900/95 p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all duration-150 cursor-grab active:cursor-grabbing hover:-translate-y-0.5 hover:border-[#0c6b53]/40 hover:shadow-[0_8px_20px_-10px_rgba(15,23,42,0.14)]',
        isCompleted && 'bg-slate-50/80 dark:bg-slate-800/40',
      )}
    >
      <div className="flex items-start gap-2">
        <GripVertical className="mt-0.5 h-4 w-4 shrink-0 text-slate-300 dark:text-slate-600 transition-colors group-hover:text-slate-400" />
        <div className="min-w-0 flex-1 cursor-pointer" onClick={handleEditClick}>
          <p
            className={cn(
              'text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100 transition-colors group-hover:text-[#0c6b53] dark:group-hover:text-emerald-300',
              isCompleted && 'line-through text-slate-500 dark:text-slate-400',
            )}
          >
            {task.title}
          </p>
          {task.description && (
            <p
              className={cn(
                'mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400 line-clamp-2',
                isCompleted && 'line-through',
              )}
            >
              {task.description}
            </p>
          )}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Actions for ${task.title}`}
              className="h-7 w-7 shrink-0 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onEdit(task)}>
              <Edit className="mr-2 h-4 w-4" /> Edit / View Details
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={handleScheduleClick}>
              <CalendarIcon className="mr-2 h-4 w-4" /> Schedule to Calendar
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onAddToTodoList(task)}>
              <ListTodo className="mr-2 h-4 w-4" /> Add to Tasks
            </DropdownMenuItem>
            {task.status !== 'done' && (
              <DropdownMenuItem onSelect={() => onToggleComplete(task.id)}>
                <CheckCircle className="mr-2 h-4 w-4" />
                Mark as Done
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => onArchive(task)}>
              <Archive className="mr-2 h-4 w-4" /> Archive
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {onTrash && (
              <DropdownMenuItem onSelect={() => onTrash(task)}>
                <Trash2 className="mr-2 h-4 w-4" /> Move to Trash
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => onTaskDelete(task.id)} className="text-destructive">
              <Trash2 className="mr-2 h-4 w-4" /> Delete Task
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
