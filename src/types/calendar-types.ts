

import type { DurationSource } from '@/lib/duration-source';
import type { OgeemoMenuIcon } from '@/components/icons/ogeemo-icons';

export type TaskStatus = 'todo' | 'inProgress' | 'done';

// Activity Manager capture type (Julie's redo): what kind of activity this
// record represents. Legacy docs carry no field - readers default to 'task'.
export type ActivityType = 'task' | 'appointment' | 'project' | 'note';

export interface TimeSession {
  id: string;
  startTime: Date;
  endTime: Date;
  durationSeconds: number;
  notes?: string;
}

export interface Event {
  id: string;
  orgId?: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
  title: string;
  description?: string;
  notes?: string;
  start?: Date;
  end?: Date;
  dueDate?: Date | null;
  status: TaskStatus;
  position: number;
  projectId?: string | null;
  phaseId?: string | null;
  stepId?: string | null;
  userId: string;
  attendees?: string[];
  contactId?: string | null;
  workerId?: string | null; // Added for payroll tracking
  isScheduled?: boolean;
  isTodoItem?: boolean;
  duration?: number; // in seconds, CUMULATIVE total
  // Provenance of `duration`: actual sessions vs planned schedule span vs manual entry.
  // Null/undefined on legacy docs - readers fall back to resolveDurationSource().
  durationSource?: DurationSource | null;
  isBillable?: boolean;
  billableRate?: number; // rate per hour
  sessions?: TimeSession[];
  // Billing state (OG-070): set when this Activity is placed on an invoice,
  // cleared when that invoice is deleted or the entry is removed from it.
  billedInvoiceId?: string | null;
  billedAt?: Date | null;
  urgency?: ProjectUrgency;
  importance?: ProjectImportance;
  ritualType?: 'daily' | 'weekly';
  workOrderId?: string | null;
  jobVisitId?: string | null;
  locationId?: string | null;
  locationName?: string | null;
  routeOrder?: number | null;
  assignedEmployeeIds?: string[];
  assignedWorkerName?: string | null;
  problemNote?: string | null;
  crewId?: string | null;
  activityType?: ActivityType;
}

export type ProjectStatus = 'planning' | 'active' | 'on-hold' | 'completed';
export type ProjectImportance = 'A' | 'B' | 'C';
export type ProjectUrgency = 'urgent' | 'important' | 'optional';

export interface Project {
  id: string;
  slug?: string;
  orgId?: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
  name: string;
  description?: string;
  clientId?: string | null;
  contactId?: string | null;
  userId: string;
  steps?: Partial<ProjectStep>[];
  phases?: ProjectPhase[];
  status?: ProjectStatus;
  importance?: ProjectImportance;
  urgency?: ProjectUrgency;
  projectManagerId?: string | null;
  startDate?: Date | null;
  endDate?: Date | null;
  projectValue?: number | null;
  location?: string;
}

export interface ProjectPhase {
  id: string;
  name: string;
  order: number;
}

export interface ProjectStep {
  id: string;
  title: string;
  description?: string;
  durationMinutes?: number;
  isBillable: boolean;
  connectToCalendar: boolean;
  startTime: Date | null;
  isCompleted: boolean;
}

export interface ProjectTemplate {
  id: string;
  name: string;
  description: string;
  tasks: Omit<Event, 'id' | 'projectId' | 'userId'>[];
  userId: string;
}

export interface ProjectFolder {
  id: string;
  name: string;
  parentId?: string | null;
  userId: string;
}

export interface ActionChipData {
  id: string;
  label: string;
  icon: OgeemoMenuIcon;
  href: string | { pathname: string; query?: { [key: string]: string } };
  userId: string;
}

export interface StoredTimerState {
  eventId: string;
  notes: string;
  isActive: boolean;
  isPaused: boolean;
  startTime: number;
  pauseTime: number | null;
  totalPausedDuration: number;
}

export interface Idea {
  id: string;
  orgId?: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
  title: string;
  description?: string;
  status: 'Yes' | 'No' | 'Maybe';
  position: number;
  userId: string;
}
