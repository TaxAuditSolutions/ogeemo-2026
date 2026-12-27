import { Crown, Building2 } from "lucide-react";
import { OGEEMO_ICONS, type OgeemoMenuIcon } from '@/components/icons/ogeemo-icons';
import { accountingMenuItems } from '@/data/accounting-menu-items';
import hrMenuItems from '@/data/hr-menu-items';

export interface MenuItem {
  href: string;
  label: string;
  icon: OgeemoMenuIcon;
  keywords?: string[];
  adminOnly?: boolean;
  masterTenantOnly?: boolean;
}

const combinedMenuItems: MenuItem[] = [
  { href: "/action-manager", label: "My Menu", icon: OGEEMO_ICONS['my-menu'] },
  { href: "/welcome", label: "Your Day", icon: OGEEMO_ICONS['your-day'] },
  { href: "/knowledge-base", label: "Knowledge Base", icon: OGEEMO_ICONS['knowledge-base'] },
  { href: "/learn", label: "Learn Ogeemo", icon: OGEEMO_ICONS['learn-ogeemo'] },
  { href: "/event-manager", label: "Activity Manager", icon: OGEEMO_ICONS['activity-manager'] },
  { href: "/action-manager/manage", label: "Manage My Menu", icon: OGEEMO_ICONS['manage-my-menu'] },
  { href: "/workflows", label: "Workflows", icon: OGEEMO_ICONS['workflows'] },
  { href: "/", label: "Ogeemo Web", icon: OGEEMO_ICONS['ogeemo-web'] },
  { href: "/hr-manager", label: "HR Hub", icon: OGEEMO_ICONS['hr-hub'] },
  { href: "/crm/plan", label: "CRM Hub", icon: OGEEMO_ICONS['crm-hub'] },
  { href: "/inventory-manager/track", label: "Inventory", icon: OGEEMO_ICONS['inventory'] },
  { href: "/marketing-manager", label: "Marketing", icon: OGEEMO_ICONS['marketing'] },
  { href: "/google", label: "Google Apps", icon: OGEEMO_ICONS['google-apps'] },
  { href: "/hytexercise", label: "Hytexercise", icon: OGEEMO_ICONS['hytexercise'] },
  { href: "/tools/image-generator", label: "Image Generator", icon: OGEEMO_ICONS['image-generator'] },
  { href: "/settings", label: "Settings", icon: OGEEMO_ICONS['settings'] },
  { href: "/image-manager", label: "Image Manager", icon: OGEEMO_ICONS['image-manager'] },
  { href: "/backup", label: "Backups", icon: OGEEMO_ICONS['backups'] },
  { href: "/user-manager", label: "User Manager", icon: OGEEMO_ICONS['user-manager'], adminOnly: true },
  { href: "/owner", label: "Ogeemo Owner", icon: Crown, masterTenantOnly: true },
  { href: "/tenant-manager", label: "Tenant Manager", icon: Building2, masterTenantOnly: true },
  { href: "/inquiries", label: "Inquiries", icon: OGEEMO_ICONS['inquiries'], adminOnly: true },
  { href: "/contacts", label: "Contacts Hub", icon: OGEEMO_ICONS['contacts-hub'] },
  { href: "/projects/all", label: "Projects", icon: OGEEMO_ICONS['projects'] },
  { href: "/project-status", label: "Project Status", icon: OGEEMO_ICONS['project-status'] },
  { href: "/to-do", label: "Tasks", icon: OGEEMO_ICONS['to-do-list'], keywords: ["to-do", "todo", "to do", "to-do list"] },
  { href: "/calendar", label: "Calendar", icon: OGEEMO_ICONS['calendar'] },
  { href: "/document-manager", label: "Document Manager", icon: OGEEMO_ICONS['document-manager'] },
  { href: "/user-notes", label: "User Notes", icon: OGEEMO_ICONS['user-notes'] },
  { href: "/meetings", label: "Meetings", icon: OGEEMO_ICONS['meetings'] },
  { href: "/idea-board", label: "Idea Board", icon: OGEEMO_ICONS['idea-board'] },
  { href: "/reports", label: "Reports Hub", icon: OGEEMO_ICONS['reports-hub'] },
  { href: "/reports/work-activity", label: "Work Activity Summary", icon: OGEEMO_ICONS['work-activity-summary'] },
  { href: "/reports/client-statement", label: "Client Statement", icon: OGEEMO_ICONS['client-statement'] },
  { href: "/reports/time-log", label: "Employee Time Log Report", icon: OGEEMO_ICONS['employee-time-log-report'] },
  { href: "/reports/client-time-log", label: "Client Time Log Report", icon: OGEEMO_ICONS['client-time-log-report'] },
  { href: "/reports/search", label: "Advanced Search", icon: OGEEMO_ICONS['advanced-search'] },
  { href: "/feedback", label: "Ogeemo Community", icon: OGEEMO_ICONS['ogeemo-community'] },
  ...accountingMenuItems,
  ...hrMenuItems,
];

export const allMenuItems: MenuItem[] = combinedMenuItems.filter(
  (item, index, items) => items.findIndex((candidate) => candidate.href === item.href) === index,
);

/**
 * Core daily-workflow destinations (beta default Workspace), in workflow
 * order: customer -> project -> work/activity -> schedule -> recorded time
 * -> billing.
 *
 * Beta feedback: the default Workspace should mirror the user's business
 * workflow, not Ogeemo's internal module categories (e.g. Contacts buried
 * under "Relationships"). Coordination: OG-065 (which destinations are
 * surfaced by default) and OG-035 (the navigation/default Groups mechanism).
 * Named constant so it can later seed a selectable workflow preset;
 * personalization always wins over defaults.
 */
export const CORE_WORKFLOW_DESTINATIONS = [
    '/contacts',
    '/projects/all',
    '/event-manager',
    '/calendar',
    '/reports/time-log',
    // Billing closes the recorded-time loop (OG-065: billable work leads
    // naturally into invoicing - beta feedback on Time Log -> Invoice).
    '/accounting/invoices/create',
];

/**
 * Default items of the sidebar's Workspace group: the core workflow first,
 * then personal/workspace extras (To-Do, Documents, Notes and Meetings exist
 * in no other group, so they must stay here).
 */
export const WORKSPACE_GROUP_ITEMS = [
    ...CORE_WORKFLOW_DESTINATIONS,
    '/action-manager',
    '/welcome',
    '/knowledge-base',
    '/learn',
    '/workflows',
    '/to-do',
    '/document-manager',
    '/user-notes',
    '/meetings',
    '/feedback',
];