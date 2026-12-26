
"use client";

import React, { useState, useEffect, useCallback, memo } from 'react';
import Link from 'next/link';
import { usePathname } from "next/navigation";
import { allMenuItems, WORKSPACE_GROUP_ITEMS, type MenuItem } from '@/lib/menu-items';
import { getUserWorkflows } from '@/services/workflow-service';
import { resolveWorkspaceItemHrefs } from '@/lib/workspace-workflow';
import { allApps as allGoogleApps } from '@/lib/google-apps';
import { useUserPreferences } from '@/hooks/use-user-preferences';
import { DraggableMenuItem } from './DraggableMenuItem';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { ExternalLink, Crown, X, ArrowDownAZ, ArrowUpZA, ChevronDown } from 'lucide-react';
import { OGEEMO_ICONS, OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { getActionChips } from '@/services/project-service';
import { type ActionChipData } from '@/types/calendar-types';
import { ActionChipMenu } from './ActionChipMenu';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useSidebarView } from '@/context/sidebar-view-context';
import { cn } from '@/lib/utils';
import { getUserProfile, type AccessLevel, type SidebarAccessConfig } from '@/core/user-profile-service';
import { canAccessUserManager } from '@/core/rbac';
import { useSidebar } from '@/components/ui/sidebar';
import { filterMenuItems, sortMenuItemsByLabel, type MenuSortDirection } from '@/lib/menu-filter';

export const groupedMenuItems: Record<string, { icon: any; items: string[]; masterTenantOnly?: boolean }> = {
    'Ogeemo Owner': { icon: Crown, items: ['/owner', '/tenant-manager'], masterTenantOnly: true },
    // Core workflow first (customer -> project -> work -> schedule -> time,
    // OG-065), then personal extras. Contacts/Projects also remain in their
    // module groups - cross-group duplication already has precedent.
    Workspace: { icon: OGEEMO_ICONS['my-menu'], items: WORKSPACE_GROUP_ITEMS },
    Relationships: { icon: OGEEMO_ICONS['contacts-hub'], items: ['/contacts', '/crm/plan'] },
    // People = your internal team (workers, HR, leave); Relationships stays
    // outward-facing (contacts, leads).
    People: { icon: OGEEMO_ICONS['hr-hub'], items: ['/workers', '/hr-manager', '/hr-manager/time-off'] },
    Operations: { icon: OGEEMO_ICONS['projects'], items: ['/projects/all', '/project-status', '/accounting'] },
    Accounting: { icon: OGEEMO_ICONS['accounting-hub'], items: ['/accounting', '/accounting/ai-audit', '/accounting/audit-readiness', '/accounting/invoices/create', '/accounting/quotes/create', '/accounting/quotes', '/accounting/accounts-receivable', '/accounting/service-items'] },
    Reports: { icon: OGEEMO_ICONS['reports-hub'], items: ['/reports', '/reports/work-activity', '/reports/client-statement', '/reports/time-log', '/reports/client-time-log', '/reports/search'] },
    Growth: { icon: OGEEMO_ICONS['marketing'], items: ['/feedback', '/', '/marketing-manager', '/idea-board'] },
    Administration: { icon: OGEEMO_ICONS['settings'], items: ['/image-manager', '/backup', '/tools/image-generator', '/user-manager'] },
    'Google Apps': { icon: OGEEMO_ICONS['google-apps'], items: ['/google'] },
};

const GroupedMenuView = memo(({ pathname, isAdmin, isMasterTenant, accessLevel, workspaceItems }: { pathname: string, isAdmin: boolean, isMasterTenant: boolean, accessLevel: string | null, workspaceItems: string[] }) => (
    // Beta feedback (Time Log discoverability): the primary Workflow group
    // opens by default so core destinations like Time Logs are immediately
    // identifiable without expanding anything.
    <Accordion type="multiple" defaultValue={['Ogeemo Owner', 'Workspace']} className="w-full space-y-1">
        {Object.entries(groupedMenuItems).map(([groupName, groupData]) => {
            const ownerConsoleVisible = groupData.masterTenantOnly && (isMasterTenant || accessLevel === 'super_admin');
            if (groupData.masterTenantOnly && !ownerConsoleVisible) return null;

            // The Google Apps group renders external Google apps instead of internal routes.
            if (groupName === 'Google Apps') {
                return (
                    <AccordionItem value="google-apps" key="google-apps" className="border-b-0">
                        <AccordionTrigger aria-label="Google Apps" className="p-0 hover:no-underline group-data-[collapsible=icon]:[&>svg]:hidden">
                            <div className="flex h-9 w-full items-center justify-start gap-2 rounded-md p-2 text-sm font-bold text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground group-data-[collapsible=icon]:justify-center">
                                <OgeemoIcon name="google-apps" className="h-5 w-5" />
                                <span className="group-data-[collapsible=icon]:hidden">Google Apps</span>
                            </div>
                        </AccordionTrigger>
                        <AccordionContent className="pt-1 pl-4 group-data-[collapsible=icon]:hidden">
                            <div className="space-y-1">
                                {allGoogleApps.map(app => {
                                    const AppIcon = app.icon;
                                    return (
                                        <Button
                                            key={app.href}
                                            asChild
                                            variant="ghost"
                                            className="w-full justify-start gap-3 h-9 text-sm hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                                        >
                                            <a href={app.href} target="_blank" rel="noopener noreferrer">
                                                <AppIcon className="h-4 w-4" />
                                                <span>{app.name}</span>
                                                <ExternalLink className="ml-auto h-3 w-3" />
                                            </a>
                                        </Button>
                                    );
                                })}
                            </div>
                        </AccordionContent>
                    </AccordionItem>
                );
            }

            const CategoryIcon = groupData.icon;
            // The Workspace group is navigation-defaults aware: an active
            // user workflow overrides it, otherwise the default items apply
            // (resolution + fallbacks live in src/lib/workspace-workflow.ts).
            const itemHrefs = groupName === 'Workspace' ? workspaceItems : groupData.items;
            const groupItems = itemHrefs
                .map(href => allMenuItems.find(item => item.href === href))
                .filter(Boolean) as MenuItem[];

            const filteredItems = groupItems.filter(item => {
                if (item.adminOnly && !isAdmin) return false;
                if (item.masterTenantOnly && !(isMasterTenant || accessLevel === 'super_admin')) return false;
                return true;
            });

            if (filteredItems.length === 0) return null;

            return (
                <AccordionItem value={groupName} key={groupName} className="border-b-0">
                    <AccordionTrigger aria-label={groupName} className="p-0 hover:no-underline group-data-[collapsible=icon]:[&>svg]:hidden">
                        <div className="flex h-9 w-full items-center justify-start gap-2 rounded-md p-2 text-sm font-bold text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground group-data-[collapsible=icon]:justify-center">
                            <CategoryIcon className="h-5 w-5 shrink-0" />
                            <span className="group-data-[collapsible=icon]:hidden">{groupName}</span>
                        </div>
                    </AccordionTrigger>
                    <AccordionContent className="pt-1 pl-4 group-data-[collapsible=icon]:hidden">
                        <div className="space-y-1">
                            {filteredItems.map(item => (
                                <DraggableMenuItem
                                    key={item.href}
                                    item={item}
                                    index={-1}
                                    isActive={pathname === item.href || (item.href !== '/' && item.href !== '/action-manager' && pathname.startsWith(item.href))}
                                    moveMenuItem={() => { }}
                                    isDraggable={false}
                                    isCompact={true}
                                />
                            ))}
                        </div>
                    </AccordionContent>
                </AccordionItem>
            );
        })}
    </Accordion>
));

GroupedMenuView.displayName = "GroupedMenuView";

export function MainMenu() {
    const pathname = usePathname();
    const [menuItems, setMenuItems] = useState<MenuItem[]>(allMenuItems);
    const [filterQuery, setFilterQuery] = useState('');
    const [actionChips, setActionChips] = useState<ActionChipData[]>([]);
    const { preferences, isLoading: isLoadingPreferences, updatePreferences } = useUserPreferences();
    const { user, accessLevel, isMasterTenant } = useAuth();
    const { toast } = useToast();
    const { view, setView } = useSidebarView();
    const [isSavingDefaultView, setIsSavingDefaultView] = useState(false);
    const [isLoadingChips, setIsLoadingChips] = useState(true);
    const [profileAccessLevel, setProfileAccessLevel] = useState<AccessLevel | null>(null);
    const [sidebarAccess, setSidebarAccess] = useState<SidebarAccessConfig | undefined>(undefined);
    const { isPinned, togglePinned } = useSidebar();
    // Resolved Workspace items: an active workflow (Workflows page) overrides
    // the default; anything unexpected falls back to WORKSPACE_GROUP_ITEMS.
    const [workspaceItems, setWorkspaceItems] = React.useState<string[]>([...WORKSPACE_GROUP_ITEMS]);

    useEffect(() => {
        let cancelled = false;
        const resolve = async () => {
            try {
                const activeId = preferences?.activeWorkflowId;
                if (!user || !activeId) {
                    if (!cancelled) setWorkspaceItems([...WORKSPACE_GROUP_ITEMS]);
                    return;
                }
                const workflows = await getUserWorkflows(user.uid);
                if (!cancelled) {
                    const resolved = resolveWorkspaceItemHrefs(workflows, activeId, WORKSPACE_GROUP_ITEMS);
                    if (!resolved.includes('/action-manager')) {
                        resolved.push('/action-manager');
                    }
                    if (!resolved.includes('/learn')) {
                        resolved.push('/learn');
                    }
                    if (!resolved.includes('/feedback')) {
                        resolved.push('/feedback');
                    }
                    setWorkspaceItems(resolved);
                }
            } catch {
                if (!cancelled) setWorkspaceItems([...WORKSPACE_GROUP_ITEMS]);
            }
        };
        void resolve();
        // The Workflows page dispatches this after save/apply/delete so the
        // sidebar refreshes without a reload.
        const handleWorkflowsUpdated = () => void resolve();
        window.addEventListener('workflowsUpdated', handleWorkflowsUpdated);
        return () => {
            cancelled = true;
            window.removeEventListener('workflowsUpdated', handleWorkflowsUpdated);
        };
    }, [user, preferences?.activeWorkflowId]);

    useEffect(() => {
        if (!user) {
            setProfileAccessLevel(null);
            setSidebarAccess(undefined);
            return;
        }
        let cancelled = false;
        (async () => {
            try {
                const profile = await getUserProfile(user.uid);
                if (!cancelled) {
                    setProfileAccessLevel(profile?.accessLevel ?? null);
                    setSidebarAccess(profile?.sidebarAccess ?? undefined);
                }
            } catch (error) {
                console.error("Failed to check admin status", error);
                if (!cancelled) {
                    setProfileAccessLevel(null);
                    setSidebarAccess(undefined);
                }
            }
        })();
        return () => { cancelled = true; };
    }, [user]);

    // Claims are the primary source; the Firestore profile covers users whose claims were never set.
    const isAdmin = canAccessUserManager(accessLevel) || canAccessUserManager(profileAccessLevel);

    const sortMenuItems = useCallback((order: string[]) => {
        const orderedItems = order
            .map(href => allMenuItems.find(item => item.href === href))
            .filter(Boolean) as MenuItem[];
        const remainingItems = allMenuItems.filter(item => !order.includes(item.href));
        return [...orderedItems, ...remainingItems];
    }, []);

    const refreshMenuOrder = useCallback(async () => {
        if (user && preferences?.menuOrder) {
            const savedOrder = preferences.menuOrder;
            if (savedOrder && savedOrder.length > 0) {
                setMenuItems(sortMenuItems(savedOrder));
            } else {
                setMenuItems([...allMenuItems].sort((a, b) => a.label.localeCompare(b.label)));
            }
        }
    }, [user, preferences, sortMenuItems]);

    useEffect(() => {
        refreshMenuOrder();

        const handleMenuOrderChange = () => refreshMenuOrder();
        window.addEventListener('menuOrderChanged', handleMenuOrderChange);
        return () => window.removeEventListener('menuOrderChanged', handleMenuOrderChange);

    }, [refreshMenuOrder]);

    useEffect(() => {
        if (view !== 'fullMenu') setFilterQuery('');
    }, [view]);

    const loadChips = useCallback(async () => {
        if (user) {
            setIsLoadingChips(true);
            try {
                const chips = await getActionChips(user.uid);
                setActionChips(chips);
            } catch (error) {
                console.error("Failed to load shortcuts for sidebar:", error);
            } finally {
                setIsLoadingChips(false);
            }
        }
    }, [user]);

    useEffect(() => {
        loadChips();
        const handleChipsUpdate = () => loadChips();
        window.addEventListener('chipsUpdated', handleChipsUpdate);
        return () => window.removeEventListener('chipsUpdated', handleChipsUpdate);
    }, [loadChips]);

    const moveMenuItem = useCallback((dragIndex: number, hoverIndex: number) => {
        setMenuItems((prevItems: MenuItem[]) => {
            const newItems = [...prevItems];
            const [draggedItem] = newItems.splice(dragIndex, 1);
            newItems.splice(hoverIndex, 0, draggedItem);
            return newItems;
        });
    }, []);

    const handleSortMenuItems = (direction: MenuSortDirection) => {
        setMenuItems((currentItems) => sortMenuItemsByLabel(currentItems, direction));
    };

    const handleSaveChanges = async () => {
        if (!user) return;
        try {
            const orderToSave = menuItems.map(item => item.href);
            updatePreferences({ menuOrder: orderToSave });
            toast({
                title: "Menu Order Saved",
                description: "Your new menu order has been saved."
            });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Save Failed', description: error.message });
        }
    };

    // Save the view currently shown (All / Groups / Shortcuts) as the one the
    // sidebar opens with on later visits. Same preference as Settings >
    // Sidebar Layout, so both places stay in step.
    const VIEW_LABELS: Record<typeof view, string> = { fullMenu: 'All', grouped: 'Groups', dashboard: 'My Menu' };
    const savedView = preferences?.defaultSidebarView || 'grouped';
    const isViewSaved = savedView === view;

    const handleSetDefaultView = async () => {
        if (isViewSaved) return;
        setIsSavingDefaultView(true);
        const saved = await updatePreferences({ defaultSidebarView: view });
        setIsSavingDefaultView(false);
        if (!saved) {
            toast({
                variant: 'destructive',
                title: 'Default view not saved',
                description: 'Please try again.',
            });
            return;
        }
        toast({
            title: 'Default view saved',
            description: `The sidebar will open on ${VIEW_LABELS[view]} next time.`,
        });
    };

    // Shortcuts collapse so the map stays primary; the choice
    // persists per user, and icon-collapsed sidebars always show them.
    const shortcutsExpanded = preferences?.shortcutsExpanded ?? false;

    const toggleShortcuts = () => {
        updatePreferences({ shortcutsExpanded: !shortcutsExpanded });
    };

    const displayedMenuItems = menuItems.filter(item => {
        if (item.adminOnly && !isAdmin) return false;
        if (item.masterTenantOnly && !isMasterTenant) return false;

        if (!sidebarAccess || sidebarAccess.mode === 'inherit') {
            return true;
        }

        const href = item.href;
        if (sidebarAccess.mode === 'allowlist') {
            const allowList = sidebarAccess.allowedMenuItems ?? [];
            return allowList.includes(href);
        }

        if (sidebarAccess.mode === 'blocklist') {
            const hiddenSet = new Set(sidebarAccess.hiddenMenuItems ?? []);
            return !hiddenSet.has(href);
        }

        return true;
    });
    const filteredMenuItems = filterMenuItems(displayedMenuItems, filterQuery);

    return (
        <div className="flex flex-col h-full p-2">
            <div className="mb-2 flex items-center gap-1 rounded-md bg-muted p-1 text-black group-data-[collapsible=icon]:hidden">
                <TooltipProvider>
                    {([
                        {
                            value: 'fullMenu',
                            label: 'All',
                            Icon: OGEEMO_ICONS['utility-all'],
                            tooltip: 'Show every Ogeemo module in one searchable list',
                        },
                        {
                            value: 'grouped',
                            label: 'Groups',
                            Icon: OGEEMO_ICONS['utility-groups'],
                            tooltip: 'Browse Ogeemo modules organized by category',
                        },
                        {
                            value: 'dashboard',
                            label: 'My Menu',
                            Icon: OGEEMO_ICONS['utility-my-menu'],
                            tooltip: 'Show only your personalized My Menu shortcuts',
                        },
                    ] as const).map(({ value, label, Icon, tooltip }) => (
                        <Tooltip key={value}>
                            <TooltipTrigger asChild>
                                <Button
                                    type="button"
                                    variant={view === value ? 'secondary' : 'ghost'}
                                    className="h-8 min-w-0 flex-1 gap-1 px-1 text-[11px] text-black"
                                    onClick={() => setView(value)}
                                    aria-pressed={view === value}
                                    aria-label={`Show ${label} sidebar view`}
                                >
                                    <Icon className="h-4 w-4 shrink-0" />
                                    <span className="truncate">{label}</span>
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent side="bottom">
                                <p>{tooltip}</p>
                            </TooltipContent>
                        </Tooltip>
                    ))}
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button
                                variant={isViewSaved ? 'secondary' : 'ghost'}
                                size="icon"
                                className="h-8 w-8 shrink-0 text-black"
                                onClick={handleSetDefaultView}
                                disabled={!user || isLoadingPreferences || isSavingDefaultView}
                                aria-label={isViewSaved ? `${VIEW_LABELS[view]} is your default view` : `Save ${VIEW_LABELS[view]} as your default view`}
                                aria-pressed={isViewSaved}
                            >
                                <OgeemoIcon
                                    name="utility-save"
                                    framed={false}
                                    className={cn('h-4 w-4 transition-opacity', isViewSaved ? 'opacity-100' : 'opacity-75')}
                                />
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent side="bottom">
                            <p>{isViewSaved ? `${VIEW_LABELS[view]} is your default view` : `Save ${VIEW_LABELS[view]} as default view`}</p>
                        </TooltipContent>
                    </Tooltip>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button
                                variant={isPinned ? 'secondary' : 'ghost'}
                                size="icon"
                                className="h-8 w-8 shrink-0 text-black"
                                onClick={togglePinned}
                                aria-label={isPinned ? 'Unpin sidebar' : 'Pin sidebar'}
                                aria-pressed={isPinned}
                            >
                                <OgeemoIcon
                                    name="utility-pin"
                                    framed={false}
                                    className={cn('h-4 w-4 transition-opacity', isPinned ? 'opacity-100' : 'opacity-65')}
                                />
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent side="bottom"><p>{isPinned ? 'Unpin Sidebar' : 'Pin Sidebar'}</p></TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            </div>

            {view === 'fullMenu' && (
                <div className="mb-2 flex items-center gap-1 group-data-[collapsible=icon]:hidden">
                    <div className="relative min-w-0 flex-1">
                        <OgeemoIcon
                            name="utility-search"
                            framed={false}
                            className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2"
                        />
                        <Input
                            value={filterQuery}
                            onChange={(event) => setFilterQuery(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === 'Escape') setFilterQuery('');
                            }}
                            placeholder="Filter menu"
                            aria-label="Filter Full Menu links"
                            className="h-8 bg-background pl-8 pr-8 text-xs text-black"
                        />
                        {filterQuery && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => setFilterQuery('')}
                                aria-label="Clear menu filter"
                                className="absolute right-0.5 top-1/2 h-7 w-7 -translate-y-1/2"
                            >
                                <X className="h-3.5 w-3.5" />
                            </Button>
                        )}
                    </div>
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => handleSortMenuItems('asc')}
                                    aria-label="Sort Full Menu A-Z"
                                    className="h-8 w-8 shrink-0 bg-white text-black hover:bg-white/90"
                                >
                                    <ArrowDownAZ className="h-4 w-4" />
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent side="bottom"><p>Sort A-Z</p></TooltipContent>
                        </Tooltip>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => handleSortMenuItems('desc')}
                                    aria-label="Sort Full Menu Z-A"
                                    className="h-8 w-8 shrink-0 bg-white text-black hover:bg-white/90"
                                >
                                    <ArrowUpZA className="h-4 w-4" />
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent side="bottom"><p>Sort Z-A</p></TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                </div>
            )}

            <div className="flex-1 space-y-1">
                {view === 'fullMenu' ? (
                    filteredMenuItems.length > 0 ? filteredMenuItems.map((item, index) => (
                        <DraggableMenuItem
                            key={item.href}
                            item={item}
                            index={index}
                            isActive={(pathname || '') === item.href || (item.href !== '/' && item.href !== '/action-manager' && (pathname || '').startsWith(item.href))}
                            moveMenuItem={moveMenuItem}
                            isDraggable={false}
                            isCompact={true}
                        />
                    )) : (
                        <p className="px-2 py-4 text-center text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
                            No matching menu items.
                        </p>
                    )
                ) : view === 'dashboard' ? (
                    <ActionChipMenu chips={actionChips} isLoading={isLoadingChips} />
                ) : (
                    <GroupedMenuView pathname={pathname || ''} isAdmin={isAdmin} isMasterTenant={isMasterTenant} accessLevel={accessLevel} workspaceItems={workspaceItems} />
                )}
            </div>

            {view !== 'dashboard' && (
                <div className="mt-2 border-t border-white/10 pt-2">
                    <button
                        type="button"
                        onClick={toggleShortcuts}
                        aria-expanded={shortcutsExpanded}
                        aria-controls="sidebar-shortcuts"
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[10px] font-black uppercase tracking-[0.2em] text-sidebar-foreground/60 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground group-data-[collapsible=icon]:hidden"
                    >
                        <span>Shortcuts</span>
                        {!isLoadingChips && actionChips.length > 0 && (
                            <span className="rounded-full bg-sidebar-accent px-1.5 py-0.5 text-[9px] font-bold text-sidebar-foreground">
                                {actionChips.length}
                            </span>
                        )}
                        <ChevronDown
                            className={cn(
                                'ml-auto h-3.5 w-3.5 transition-transform',
                                shortcutsExpanded && 'rotate-180',
                            )}
                        />
                    </button>
                    <div
                        id="sidebar-shortcuts"
                        className={cn(shortcutsExpanded ? 'block' : 'hidden group-data-[collapsible=icon]:block')}
                    >
                        <ActionChipMenu chips={actionChips} isLoading={isLoadingChips} />
                    </div>
                </div>
            )}

            {view === 'fullMenu' && (
                <div className="p-2 mt-2">
                    <Button onClick={handleSaveChanges} className="w-full">
                        <OgeemoIcon name="utility-save" framed={false} className="mr-2 h-4 w-4" /> Save Changes
                    </Button>
                </div>
            )}
        </div>
    );
}