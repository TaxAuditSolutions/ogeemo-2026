
'use client';

import React, { useState } from 'react';
import { useDrop } from 'react-dnd';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Plus } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { type Event as TaskEvent, type TaskStatus, type ProjectStep } from '@/types/calendar';
import { TaskCard } from './TaskCard';
import { cn } from '@/lib/utils';
import { Checkbox } from '../ui/checkbox';
import { ItemTypes as StepItemTypes } from './DraggableStep';
import { Input } from '../ui/input';


interface TaskColumnProps {
  status: TaskStatus;
  tasks: TaskEvent[];
  projectName?: string;
  onAddTask?: () => void; // Changed to not take arguments, it will just trigger the dialog
  onDropTask: (item: TaskEvent | Partial<ProjectStep>, newStatus: TaskStatus) => void;
  onMoveCard: (dragId: string, hoverId: string) => void;
  onTaskDelete: (taskId: string) => void;
  onToggleComplete: (taskId: string) => void;
  onEdit: (task: TaskEvent) => void;
  onMakeProject: (task: TaskEvent) => void;
  onArchive: (task: TaskEvent) => void;
  onSchedule?: (task: TaskEvent) => void;
  selectedTaskIds: string[];
  onToggleSelect: (taskId: string, event?: React.MouseEvent) => void;
  onToggleSelectAll: (status: TaskStatus) => void;
  onAddToTodoList: (task: TaskEvent) => void;
  onTrash?: (task: TaskEvent) => void;
}

const columnTitles: Record<TaskStatus, string> = {
  todo: 'To Do',
  inProgress: 'In Progress',
  done: 'Done',
};

const columnBadgeClasses: Record<TaskStatus, string> = {
  todo: 'bg-white/90 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
  inProgress: 'bg-[#fdf1dc] text-[#9a6314] dark:bg-amber-950/60 dark:text-amber-300',
  done: 'bg-[#e6f4ee] text-[#0c6b53] dark:bg-emerald-950/60 dark:text-emerald-300',
};

export function TaskColumn({
  status,
  tasks,
  onAddTask,
  onDropTask,
  onMoveCard,
  onTaskDelete,
  onToggleComplete,
  onEdit,
  onMakeProject,
  onArchive,
  onSchedule,
  selectedTaskIds,
  onToggleSelect,
  onToggleSelectAll,
  onAddToTodoList,
  onTrash,
}: TaskColumnProps) {
  const [{ isOver, canDrop }, drop] = useDrop(() => ({
    accept: ['task', StepItemTypes.STEP],
    drop: (item: TaskEvent | Partial<ProjectStep>) => {
      onDropTask(item, status);
    },
    collect: (monitor) => ({
      isOver: monitor.isOver(),
      canDrop: monitor.canDrop(),
    }),
  }));

  const columnTaskIds = React.useMemo(() => tasks.map(t => t.id), [tasks]);
  const selectedInColumn = selectedTaskIds.filter(id => columnTaskIds.includes(id));

  const allInColumnSelected = tasks.length > 0 && selectedInColumn.length === tasks.length;
  const someInColumnSelected = selectedInColumn.length > 0 && !allInColumnSelected;

  return (
    <section
      ref={(node) => { drop(node); }}
      aria-label={`${columnTitles[status]} tasks`}
      className={cn(
        'flex flex-col overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors',
        isOver && canDrop && 'border-[#0c6b53] ring-2 ring-[#0c6b53]/20 bg-emerald-50/20 dark:bg-emerald-950/20',
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-slate-800/60 px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={cn(
              'inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-semibold tracking-tight',
              columnBadgeClasses[status],
            )}
          >
            {columnTitles[status]}
          </span>
          <span className="text-xs font-semibold tabular-nums text-[#23433a]/75 dark:text-slate-300">
            {tasks.length}
          </span>
        </div>
        {status === 'todo' && onAddTask && (
          <Button
            size="sm"
            onClick={onAddTask}
            className="h-8 rounded-lg bg-[#0c6b53] hover:bg-[#095542] text-white px-2.5 text-xs font-semibold shadow-xs whitespace-nowrap"
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            Add task
          </Button>
        )}
      </div>

      <ScrollArea className="flex-1">
        <div className="p-3.5 space-y-2.5 min-h-[220px]">
          {tasks.length === 0 ? (
            <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 px-3 text-center text-xs text-slate-400 dark:text-slate-500">
              {status === 'todo'
                ? 'No tasks yet. Add one above or drop a card here.'
                : `Drop tasks here to mark as ${columnTitles[status].toLowerCase()}.`}
            </div>
          ) : (
            tasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                onMoveCard={onMoveCard}
                onEdit={onEdit}
                onTaskDelete={() => onTaskDelete(task.id)}
                onToggleComplete={onToggleComplete}
                onMakeProject={onMakeProject}
                onArchive={onArchive}
                onSchedule={onSchedule}
                onAddToTodoList={onAddToTodoList}
                onTrash={onTrash}
              />
            ))
          )}
        </div>
      </ScrollArea>
    </section>
  );
}
