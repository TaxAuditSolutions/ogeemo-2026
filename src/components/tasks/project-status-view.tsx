'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useDrop } from 'react-dnd';
import { LoaderCircle } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import {
  getProjects,
  updateProject,
  deleteProject,
  getTasksForProject,
  type Project,
  type ProjectStatus,
} from '@/services/project-service';
import { getContacts, type Contact } from '@/services/contact-service';
import { getWorkers, type Worker } from '@/services/payroll-service';
import { DraggableProjectCard, ItemTypes } from '@/components/dashboard/DraggableProjectCard';
import { ProjectViewsHeader } from '@/components/projects/project-views-header';
import { EditProjectDialog } from '@/components/projects/edit-project-dialog';
import { getProjectPath } from '@/lib/project-url';
import { cn } from '@/lib/utils';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../ui/alert-dialog';

const statusColumns: ProjectStatus[] = ['planning', 'active', 'on-hold', 'completed'];

const statusTitles: Record<ProjectStatus, string> = {
  planning: 'Planning',
  active: 'Active',
  'on-hold': 'On hold',
  completed: 'Completed',
};

const statusHeaderAccent: Record<ProjectStatus, string> = {
  planning: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  active: 'bg-[#e6f4ee] text-[#0c6b53] dark:bg-emerald-950/60 dark:text-emerald-300',
  'on-hold': 'bg-[#fdf1dc] text-[#9a6314] dark:bg-amber-950/60 dark:text-amber-300',
  completed: 'bg-slate-100 text-slate-500 dark:bg-slate-800/70 dark:text-slate-400',
};

const ProjectColumn = ({
  title,
  status,
  projects,
  clientMap,
  onDrop,
  onEdit,
  onDelete,
}: {
  title: string;
  status: ProjectStatus;
  projects: Project[];
  clientMap: Map<string, string>;
  onDrop: (item: Project, targetStatus: ProjectStatus) => void;
  onEdit: (project: Project) => void;
  onDelete: (project: Project) => void;
}) => {
  const [{ isOver, canDrop }, drop] = useDrop(() => ({
    accept: ItemTypes.PROJECT_CARD,
    drop: (item: Project) => onDrop(item, status),
    collect: (monitor) => ({
      isOver: monitor.isOver(),
      canDrop: monitor.canDrop(),
    }),
  }));

  const router = useRouter();

  const handleCardClick = (project: Project) => {
    router.push(getProjectPath(project));
  };

  return (
    <section
      ref={(node) => {
        drop(node);
      }}
      className={cn(
        'flex min-h-[380px] flex-col overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors',
        isOver && canDrop && 'border-[#0c6b53]/50 bg-emerald-50/35 dark:bg-emerald-950/20',
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/75 dark:border-slate-800 bg-[#eef5f2] dark:bg-slate-800/60 px-4 py-3">
        <span
          className={cn(
            'inline-flex items-center rounded-full px-3 py-0.5 text-xs font-semibold',
            statusHeaderAccent[status],
          )}
        >
          {title}
        </span>
        <span className="text-xs font-semibold tabular-nums text-[#23433a] dark:text-slate-300">
          {projects.length} {projects.length === 1 ? 'project' : 'projects'}
        </span>
      </div>

      <div className="flex-1 space-y-3 p-3.5">
        {projects.length === 0 ? (
          <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 px-4 text-center text-xs text-slate-400 dark:text-slate-500">
            Drop a project here
          </div>
        ) : (
          projects.map((project, index) => (
            <DraggableProjectCard
              key={project.id}
              project={project}
              clientName={clientMap.get(project.contactId || project.clientId || '') || 'Internal project'}
              index={index}
              status={status}
              moveCard={() => {}}
              onClick={() => handleCardClick(project)}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))
        )}
      </div>
    </section>
  );
};

export function ProjectStatusView({ embedded = false }: { embedded?: boolean } = {}) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [projectToEdit, setProjectToEdit] = useState<Project | null>(null);
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);

  const { user } = useAuth();
  const { toast } = useToast();

  const loadData = useCallback(async () => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const [fetchedProjects, fetchedContacts, fetchedWorkers] = await Promise.all([
        getProjects(user.uid),
        getContacts(user.uid),
        getWorkers(user.uid).catch(() => []),
      ]);
      setProjects(fetchedProjects);
      setContacts(fetchedContacts);
      setWorkers(fetchedWorkers);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to load projects', description: error.message });
    } finally {
      setIsLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const clientMap = useMemo(() => {
    return new Map(
      contacts.map((c) => [c.id, c.businessName?.trim() || c.name || 'Unnamed contact']),
    );
  }, [contacts]);

  const projectsByStatus = useMemo(() => {
    const grouped: Record<ProjectStatus, Project[]> = {
      planning: [],
      active: [],
      'on-hold': [],
      completed: [],
    };
    projects.forEach((p) => {
      const status = p.status || 'planning';
      if (grouped[status]) {
        grouped[status].push(p);
      }
    });
    return grouped;
  }, [projects]);

  const handleDropProject = useCallback(
    async (project: Project, newStatus: ProjectStatus) => {
      if (project.status === newStatus) return;

      const originalProjects = [...projects];
      setProjects((prev) =>
        prev.map((p) => (p.id === project.id ? { ...p, status: newStatus } : p)),
      );

      try {
        await updateProject(project.id, { status: newStatus });
        toast({
          title: 'Project Status Updated',
          description: `"${project.name}" moved to ${statusTitles[newStatus]}.`,
        });
      } catch (error: any) {
        setProjects(originalProjects);
        toast({ variant: 'destructive', title: 'Update Failed', description: error.message });
      }
    },
    [projects, toast],
  );

  const handleConfirmDelete = async () => {
    if (!projectToDelete) return;
    try {
      const tasksToDelete = await getTasksForProject(user?.uid, projectToDelete.id);
      await deleteProject(
        projectToDelete.id,
        tasksToDelete.map((t) => t.id),
      );
      setProjects((prev) => prev.filter((p) => p.id !== projectToDelete.id));
      toast({ title: 'Project Deleted' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to delete project', description: error.message });
    } finally {
      setProjectToDelete(null);
    }
  };

  return (
    <>
      <div
        className={cn(
          'flex flex-col space-y-5',
          embedded
            ? 'w-full'
            : 'mx-auto min-h-full w-full max-w-[1320px] px-4 py-6 sm:px-6 lg:px-8',
        )}
      >
        {!embedded && <ProjectViewsHeader activeView="board" />}

        {isLoading ? (
          <div className="flex flex-1 items-center justify-center py-20">
            <LoaderCircle className="h-9 w-9 animate-spin text-primary" />
          </div>
        ) : (
          <div className="grid flex-1 grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {statusColumns.map((status) => (
              <ProjectColumn
                key={status}
                title={statusTitles[status]}
                status={status}
                projects={projectsByStatus[status]}
                clientMap={clientMap}
                onDrop={handleDropProject}
                onEdit={(p) => setProjectToEdit(p)}
                onDelete={(p) => setProjectToDelete(p)}
              />
            ))}
          </div>
        )}
      </div>

      {projectToEdit && (
        <EditProjectDialog
          open={Boolean(projectToEdit)}
          onOpenChange={(open) => {
            if (!open) setProjectToEdit(null);
          }}
          project={projectToEdit}
          contacts={contacts}
          workers={workers}
          onSaved={() => {
            setProjectToEdit(null);
            void loadData();
          }}
        />
      )}

      <AlertDialog
        open={!!projectToDelete}
        onOpenChange={(open) => {
          if (!open) setProjectToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete project?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete &ldquo;{projectToDelete?.name}&rdquo; and all associated tasks. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              className="bg-destructive hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
