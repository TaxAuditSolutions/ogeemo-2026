'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useDrag, useDrop } from 'react-dnd';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { HelpTip } from '@/components/ui/help-tip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  ArrowDownAZ,
  ArrowLeft,
  ArrowUpZA,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  GripVertical,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import {
  getActionChips,
  getAvailableActionChips,
  getDefaultDashboardActionChips,
  getTrashedActionChips,
  trashActionChips,
  updateActionChips,
  updateAvailableActionChips,
  type ActionChipData,
} from '@/services/project-service';
import { allMenuItems } from '@/lib/menu-items';
import { openModeFor } from '@/lib/action-links';
import { cn } from '@/lib/utils';
import AddActionDialog from './AddActionDialog';

const LIBRARY_DND_TYPES = {
  MY_CHIP_ROW: 'actionChipLibraryMyRow',
  CATALOG_CHIP: 'actionChipLibraryCatalogChip',
} as const;

type LibraryTab = 'ogeemo' | 'custom';

type CategoryKey =
  | 'all'
  | 'workspace'
  | 'work'
  | 'contacts'
  | 'billing'
  | 'accounting'
  | 'payroll-tax'
  | 'reports'
  | 'resources';

interface CategoryDefinition {
  key: Exclude<CategoryKey, 'all'>;
  filterLabel: string;
  sectionTitle: string;
}

const CATEGORY_DEFINITIONS: CategoryDefinition[] = [
  { key: 'workspace', filterLabel: 'Workspace', sectionTitle: 'Workspace & navigation' },
  { key: 'work', filterLabel: 'Work', sectionTitle: 'Work & project management' },
  { key: 'contacts', filterLabel: 'Contacts', sectionTitle: 'Contacts & team' },
  { key: 'billing', filterLabel: 'Billing', sectionTitle: 'Billing & documents' },
  { key: 'accounting', filterLabel: 'Accounting', sectionTitle: 'Accounting' },
  { key: 'payroll-tax', filterLabel: 'Payroll & tax', sectionTitle: 'Payroll & tax' },
  { key: 'reports', filterLabel: 'Reports', sectionTitle: 'Reports' },
  { key: 'resources', filterLabel: 'Resources', sectionTitle: 'Resources' },
];

const RETIRED_HREFS = new Set(['/welcome', '/workflows', '/make-it-your-own']);

const EXACT_CATEGORY_BY_HREF: Record<string, Exclude<CategoryKey, 'all'>> = {
  // Workspace & navigation
  '/action-manager': 'workspace',
  '/action-manager/manage': 'workspace',
  '/reports/search': 'workspace',
  '/settings': 'workspace',
  '/user-manager': 'workspace',
  '/backup': 'workspace',
  '/image-manager': 'workspace',
  '/tools/image-generator': 'workspace',
  '/google': 'workspace',
  '/': 'workspace',
  '/owner': 'workspace',
  '/tenant-manager': 'workspace',

  // Work & project management
  '/projects': 'work',
  '/calendar': 'work',
  '/event-manager': 'work',
  '/project-status': 'work',
  '/to-do': 'work',
  '/accounting/work-orders': 'work',
  '/user-notes': 'work',
  '/meetings': 'work',
  '/idea-board': 'work',
  '/inventory-manager/track': 'work',
  '/marketing-manager': 'work',
  '/field-app': 'work',
  '/hytexercise': 'work',

  // Contacts & team
  '/contacts': 'contacts',
  '/workers': 'contacts',
  '/hr-manager': 'contacts',
  '/hr-manager/time-off': 'contacts',
  '/crm/plan': 'contacts',
  '/inquiries': 'contacts',

  // Billing & documents
  '/accounting/invoices/create': 'billing',
  '/accounting/quotes/create': 'billing',
  '/accounting/quotes': 'billing',
  '/accounting/accounts-receivable': 'billing',
  '/document-manager': 'billing',
  '/accounting/accounts-payable': 'billing',
  '/accounting/service-items': 'billing',

  // Accounting
  '/accounting': 'accounting',
  '/accounting/ledgers': 'accounting',
  '/accounting/ledgers?tab=income': 'accounting',
  '/accounting/ledgers?tab=expenses': 'accounting',
  '/accounting/receipt-processor': 'accounting',
  '/accounting/receipt-archive': 'accounting',
  '/accounting/petty-cash': 'accounting',
  '/accounting/accrual-accounting': 'accounting',
  '/accounting/loan-manager': 'accounting',
  '/accounting/bank-statements': 'accounting',
  '/accounting/asset-management': 'accounting',
  '/accounting/ai-audit': 'accounting',
  '/accounting/audit-readiness': 'accounting',
  '/accounting/financial-snapshot': 'accounting',

  // Payroll & tax
  '/accounting/payroll/run': 'payroll-tax',
  '/accounting/payroll/settings': 'payroll-tax',
  '/accounting/payroll/history': 'payroll-tax',
  '/accounting/tax': 'payroll-tax',
  '/accounting/tax/sales-tax': 'payroll-tax',
  '/accounting/tax/categories': 'payroll-tax',

  // Reports
  '/reports': 'reports',
  '/reports/time-log': 'reports',
  '/reports/client-time-log': 'reports',
  '/reports/work-activity': 'reports',
  '/reports/client-statement': 'reports',
  '/accounting/reports/income-statement': 'reports',
  '/accounting/reports/accrual-adjustments': 'reports',

  // Resources
  '/learn': 'resources',
  '/knowledge-base': 'resources',
  '/feedback': 'resources',
};

const chipHrefRaw = (chip: ActionChipData): string =>
  typeof chip.href === 'string' ? chip.href : chip.href?.pathname || '';

const normalizeChipKey = (chip: ActionChipData): string => {
  const raw = chipHrefRaw(chip).trim().toLowerCase();
  if (raw) return raw.length > 1 && raw.endsWith('/') ? raw.slice(0, -1) : raw;
  return chip.id;
};

const isCustomChip = (chip: ActionChipData): boolean => {
  const raw = chipHrefRaw(chip);
  if (chip.id?.startsWith('custom-')) return true;
  if (/^https?:\/\//i.test(raw)) return true;
  return !allMenuItems.some((item) => item.href === raw);
};

const resolveCategory = (chip: ActionChipData): Exclude<CategoryKey, 'all'> => {
  const raw = chipHrefRaw(chip);
  const exact = EXACT_CATEGORY_BY_HREF[raw];
  if (exact) return exact;
  const pathOnly = raw.split('?')[0].split('#')[0];
  const exactPath = EXACT_CATEGORY_BY_HREF[pathOnly];
  if (exactPath) return exactPath;
  if (pathOnly.startsWith('/accounting/payroll') || pathOnly.startsWith('/accounting/tax')) {
    return 'payroll-tax';
  }
  if (pathOnly.startsWith('/accounting/reports') || pathOnly.startsWith('/reports')) {
    return 'reports';
  }
  if (pathOnly.startsWith('/accounting')) return 'accounting';
  if (pathOnly.startsWith('/hr-manager') || pathOnly.startsWith('/workers') || pathOnly.startsWith('/contacts')) {
    return 'contacts';
  }
  return 'workspace';
};

const resolveDisplayLabel = (chip: ActionChipData): string => {
  const raw = chipHrefRaw(chip);
  if (raw === '/action-manager') return 'My Action Chips';
  if (raw === '/action-manager/manage') return 'Action Chip Library';
  if (raw === '/reports/time-log' && (!chip.label || chip.label === 'Employee Time Log Report')) {
    return 'Time Logs';
  }
  if (raw === '/feedback' && (!chip.label || chip.label === 'Feedback' || chip.label === 'Community & Feedback')) {
    return 'Ogeemo Community';
  }
  const canonical = allMenuItems.find((item) => item.href === raw);
  if (!isCustomChip(chip) && canonical) {
    return canonical.label;
  }
  return chip.label;
};

const resolveChipIcon = (chip: ActionChipData) => {
  const raw = chipHrefRaw(chip);
  const canonical = allMenuItems.find((item) => item.href === raw);
  return canonical?.icon || chip.icon;
};

const isExternalHref = (chip: ActionChipData): boolean => openModeFor(chip.href).mode === 'external';

const serializeChipOrder = (chips: ActionChipData[]): string =>
  chips.map((c) => `${normalizeChipKey(c)}|${c.label}`).join('||');

interface MyActionChipRowProps {
  chip: ActionChipData;
  index: number;
  totalCount: number;
  onMove: (dragIndex: number, hoverIndex: number) => void;
  onInsertCatalogChip: (chip: ActionChipData, insertIndex: number) => void;
  onRemove: (chip: ActionChipData) => void;
}

function MyActionChipRow({
  chip,
  index,
  totalCount,
  onMove,
  onInsertCatalogChip,
  onRemove,
}: MyActionChipRowProps) {
  const rowRef = React.useRef<HTMLDivElement>(null);
  const indexRef = React.useRef(index);
  indexRef.current = index;

  const Icon = resolveChipIcon(chip);
  const label = resolveDisplayLabel(chip);
  const external = isExternalHref(chip);

  const [{ isDragging }, drag] = useDrag(
    () => ({
      type: LIBRARY_DND_TYPES.MY_CHIP_ROW,
      item: () => ({ chip, index: indexRef.current }),
      collect: (monitor) => ({
        isDragging: monitor.isDragging(),
      }),
    }),
    [chip]
  );

  const [{ isCatalogOver }, drop] = useDrop(
    () => ({
      accept: [LIBRARY_DND_TYPES.MY_CHIP_ROW, LIBRARY_DND_TYPES.CATALOG_CHIP],
      hover(item: { chip: ActionChipData; index?: number }, monitor) {
        if (!rowRef.current) return;
        if (monitor.getItemType() !== LIBRARY_DND_TYPES.MY_CHIP_ROW) return;
        const dragIndex = item.index;
        const hoverIndex = indexRef.current;
        if (typeof dragIndex !== 'number' || dragIndex === hoverIndex) return;

        const rect = rowRef.current.getBoundingClientRect();
        const clientOffset = monitor.getClientOffset();
        if (!clientOffset) return;
        const hoverMiddleY = (rect.bottom - rect.top) / 2;
        const hoverClientY = clientOffset.y - rect.top;

        if (dragIndex < hoverIndex && hoverClientY < hoverMiddleY) return;
        if (dragIndex > hoverIndex && hoverClientY > hoverMiddleY) return;

        onMove(dragIndex, hoverIndex);
        item.index = hoverIndex;
      },
      drop(item: { chip: ActionChipData }, monitor) {
        if (monitor.didDrop()) return;
        if (monitor.getItemType() === LIBRARY_DND_TYPES.CATALOG_CHIP) {
          onInsertCatalogChip(item.chip, indexRef.current);
        }
      },
      collect: (monitor) => ({
        isCatalogOver:
          monitor.isOver({ shallow: true }) &&
          monitor.getItemType() === LIBRARY_DND_TYPES.CATALOG_CHIP,
      }),
    }),
    [onMove, onInsertCatalogChip]
  );

  drag(drop(rowRef));

  return (
    <div
      ref={rowRef}
      className={cn(
        'group flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all cursor-grab active:cursor-grabbing',
        'hover:border-[#0c6b53]/45',
        isDragging && 'opacity-40 scale-[0.99]',
        isCatalogOver && 'border-[#0c6b53] ring-2 ring-[#0c6b53]/25'
      )}
    >
      <GripVertical className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-slate-600" aria-hidden="true" />
      {external ? (
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[#0c6b53]/20 bg-[#E8F5F0] text-[#0c6b53]">
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      ) : Icon ? (
        <Icon className="h-6 w-6 shrink-0" />
      ) : (
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-500">
          <Zap className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      )}
      <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800" title={label}>
        {label}
      </span>
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (index > 0) onMove(index, index - 1);
          }}
          disabled={index === 0}
          aria-label={`Move ${label} up`}
          title="Move up"
          className="flex h-6 w-5 items-center justify-center rounded text-slate-400 opacity-0 transition-opacity hover:bg-slate-100 hover:text-slate-700 focus-visible:opacity-100 group-hover:opacity-100 disabled:pointer-events-none disabled:opacity-0"
        >
          <ChevronUp className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (index < totalCount - 1) onMove(index, index + 1);
          }}
          disabled={index >= totalCount - 1}
          aria-label={`Move ${label} down`}
          title="Move down"
          className="flex h-6 w-5 items-center justify-center rounded text-slate-400 opacity-0 transition-opacity hover:bg-slate-100 hover:text-slate-700 focus-visible:opacity-100 group-hover:opacity-100 disabled:pointer-events-none disabled:opacity-0"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove(chip);
          }}
          aria-label={`Remove ${label} from My Action Chips`}
          title="Remove"
          className="ml-0.5 flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 text-slate-400 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0c6b53]/40"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

interface CatalogChipTileProps {
  chip: ActionChipData;
  isSelected: boolean;
  isCustom: boolean;
  onToggle: (chip: ActionChipData) => void;
  onEdit?: (chip: ActionChipData) => void;
  onTrash?: (chip: ActionChipData) => void;
  onOpen: (chip: ActionChipData) => void;
}

function CatalogChipTile({
  chip,
  isSelected,
  isCustom,
  onToggle,
  onEdit,
  onTrash,
  onOpen,
}: CatalogChipTileProps) {
  const Icon = resolveChipIcon(chip);
  const label = resolveDisplayLabel(chip);
  const external = isExternalHref(chip);

  const [{ isDragging }, drag] = useDrag(
    () => ({
      type: LIBRARY_DND_TYPES.CATALOG_CHIP,
      item: { chip },
      collect: (monitor) => ({
        isDragging: monitor.isDragging(),
      }),
    }),
    [chip]
  );

  return (
    <div
      ref={(node) => {
        drag(node);
      }}
      className={cn('chip-host select-none', isDragging && 'opacity-50')}
    >
      <div
        className="action-chip cursor-grab active:cursor-grabbing"
        onClick={() => onToggle(chip)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggle(chip);
          }
        }}
        title={isSelected ? `${label} — in My Action Chips (click to remove)` : `${label} — drag or click to add`}
      >
        <span className={cn('chip-icon', external && 'custom')}>
          {external ? (
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          ) : Icon ? (
            <Icon className="h-[22px] w-[22px] shrink-0" />
          ) : (
            <Zap className="h-4 w-4 text-[#315d53]" aria-hidden="true" />
          )}
          {isSelected && (
            <span
              className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#16A34A] text-white ring-1 ring-white"
              aria-label="Added to My Action Chips"
            >
              <Check className="h-2.5 w-2.5 stroke-[3]" />
            </span>
          )}
        </span>

        <span className="chip-label text-left">{label}</span>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Options for ${label}`}
              onClick={(e) => e.stopPropagation()}
              className="chip-menu"
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52" onClick={(e) => e.stopPropagation()}>
            <DropdownMenuItem onSelect={() => onToggle(chip)}>
              {isSelected ? (
                <>
                  <X className="mr-2 h-4 w-4" /> Remove from My Action Chips
                </>
              ) : (
                <>
                  <Plus className="mr-2 h-4 w-4" /> Add to My Action Chips
                </>
              )}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onOpen(chip)}>
              <ExternalLink className="mr-2 h-4 w-4" /> Open destination
            </DropdownMenuItem>
            {isCustom && onEdit && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => onEdit(chip)}>
                  <Pencil className="mr-2 h-4 w-4" /> Edit chip
                </DropdownMenuItem>
              </>
            )}
            {isCustom && onTrash && (
              <DropdownMenuItem
                onSelect={() => onTrash(chip)}
                className="text-destructive focus:text-destructive"
              >
                <Trash2 className="mr-2 h-4 w-4" /> Move to Trash
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

export function ManageDashboardView() {
  const router = useRouter();
  const { user, accessLevel, isMasterTenant } = useAuth();
  const { toast } = useToast();

  const [savedUserChips, setSavedUserChips] = React.useState<ActionChipData[]>([]);
  const [draftUserChips, setDraftUserChips] = React.useState<ActionChipData[]>([]);
  const [catalogChips, setCatalogChips] = React.useState<ActionChipData[]>([]);
  const [trashedCount, setTrashedCount] = React.useState(0);

  const [isLoading, setIsLoading] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<LibraryTab>('ogeemo');
  const [selectedCategory, setSelectedCategory] = React.useState<CategoryKey>('all');
  const [searchQuery, setSearchQuery] = React.useState('');

  const [isAddActionDialogOpen, setIsAddActionDialogOpen] = React.useState(false);
  const [chipToEdit, setChipToEdit] = React.useState<ActionChipData | null>(null);

  const isAdmin = accessLevel === 'admin' || accessLevel === 'super_admin' || isMasterTenant;

  const buildUnifiedCatalog = React.useCallback(
    (userChips: ActionChipData[], availableChips: ActionChipData[], userId: string): ActionChipData[] => {
      const byKey = new Map<string, ActionChipData>();

      // Seed with canonical Ogeemo menu items (excluding retired routes and hidden restricted items)
      for (const item of allMenuItems) {
        if (RETIRED_HREFS.has(item.href)) continue;
        if (item.masterTenantOnly && !isMasterTenant && accessLevel !== 'super_admin') continue;
        if (item.adminOnly && !isAdmin) continue;
        const builtInChip: ActionChipData = {
          id: `default-${item.href}`,
          label: item.label,
          icon: item.icon,
          href: item.href,
          userId,
        };
        byKey.set(normalizeChipKey(builtInChip), builtInChip);
      }

      // Layer stored available and user chips (preserves custom chips and any custom labels)
      for (const chip of [...availableChips, ...userChips]) {
        if (!chip) continue;
        const rawHref = chipHrefRaw(chip);
        if (RETIRED_HREFS.has(rawHref)) continue;
        const key = normalizeChipKey(chip);
        if (!byKey.has(key) || isCustomChip(chip)) {
          byKey.set(key, chip);
        }
      }

      return Array.from(byKey.values());
    },
    [accessLevel, isAdmin, isMasterTenant]
  );

  const loadChips = React.useCallback(async () => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const [userChips, availableChips, trashed] = await Promise.all([
        getActionChips(user.uid),
        getAvailableActionChips(user.uid),
        getTrashedActionChips(user.uid).catch(() => []),
      ]);
      const cleanUserChips = userChips.filter((c) => c && !RETIRED_HREFS.has(chipHrefRaw(c)));
      const unified = buildUnifiedCatalog(cleanUserChips, availableChips, user.uid);
      setSavedUserChips(cleanUserChips);
      setDraftUserChips(cleanUserChips);
      setCatalogChips(unified);
      setTrashedCount(trashed.length);
    } catch (error) {
      console.error('Failed to load Action Chips:', error);
      toast({
        variant: 'destructive',
        title: 'Failed to load Action Chips',
        description: error instanceof Error ? error.message : 'An unknown error occurred.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [user, buildUnifiedCatalog, toast]);

  React.useEffect(() => {
    loadChips();
  }, [loadChips]);

  const hasUnsavedChanges = React.useMemo(
    () => serializeChipOrder(draftUserChips) !== serializeChipOrder(savedUserChips),
    [draftUserChips, savedUserChips]
  );

  const selectedKeys = React.useMemo(
    () => new Set(draftUserChips.map((chip) => normalizeChipKey(chip))),
    [draftUserChips]
  );

  const addChipToDraft = React.useCallback((chip: ActionChipData, insertIndex?: number) => {
    const key = normalizeChipKey(chip);
    setDraftUserChips((prev) => {
      if (prev.some((c) => normalizeChipKey(c) === key)) {
        return prev;
      }
      const next = [...prev];
      if (typeof insertIndex === 'number' && insertIndex >= 0 && insertIndex <= next.length) {
        next.splice(insertIndex, 0, chip);
      } else {
        next.push(chip);
      }
      return next;
    });
  }, []);

  const removeChipFromDraft = React.useCallback((chip: ActionChipData) => {
    const key = normalizeChipKey(chip);
    setDraftUserChips((prev) => prev.filter((c) => normalizeChipKey(c) !== key));
  }, []);

  const toggleChipInDraft = React.useCallback(
    (chip: ActionChipData) => {
      const key = normalizeChipKey(chip);
      if (selectedKeys.has(key)) {
        removeChipFromDraft(chip);
      } else {
        addChipToDraft(chip);
      }
    },
    [selectedKeys, addChipToDraft, removeChipFromDraft]
  );

  const moveDraftChip = React.useCallback((dragIndex: number, hoverIndex: number) => {
    setDraftUserChips((prev) => {
      if (
        dragIndex < 0 ||
        hoverIndex < 0 ||
        dragIndex >= prev.length ||
        hoverIndex >= prev.length ||
        dragIndex === hoverIndex
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(dragIndex, 1);
      next.splice(hoverIndex, 0, moved);
      return next;
    });
  }, []);

  const [{ isOverMyList }, dropMyList] = useDrop(
    () => ({
      accept: LIBRARY_DND_TYPES.CATALOG_CHIP,
      drop(item: { chip: ActionChipData }, monitor) {
        if (monitor.didDrop()) return;
        addChipToDraft(item.chip);
      },
      collect: (monitor) => ({
        isOverMyList: monitor.isOver({ shallow: true }),
      }),
    }),
    [addChipToDraft]
  );

  const handleSortDraftChips = (direction: 'asc' | 'desc') => {
    setDraftUserChips((prev) =>
      [...prev].sort((a, b) => {
        const cmp = resolveDisplayLabel(a).localeCompare(resolveDisplayLabel(b));
        return direction === 'asc' ? cmp : -cmp;
      })
    );
  };

  const handleResetToDefault = () => {
    if (!user) return;
    setDraftUserChips(getDefaultDashboardActionChips(user.uid));
  };

  const handleCancel = () => {
    if (hasUnsavedChanges) {
      setDraftUserChips(savedUserChips);
      toast({
        title: 'Changes discarded',
        description: 'Your Action Chips were restored to the last saved setup.',
      });
    } else {
      router.push('/action-manager');
    }
  };

  const handleSaveChanges = async () => {
    if (!user || isSaving) return;
    setIsSaving(true);
    try {
      const chosenKeys = new Set(draftUserChips.map((chip) => normalizeChipKey(chip)));
      const nextAvailable = catalogChips.filter((chip) => !chosenKeys.has(normalizeChipKey(chip)));

      await Promise.all([
        updateActionChips(user.uid, draftUserChips),
        updateAvailableActionChips(user.uid, nextAvailable),
      ]);

      setSavedUserChips(draftUserChips);
      window.dispatchEvent(new Event('chipsUpdated'));
      toast({
        title: 'Action Chips Saved',
        description: 'Your left navigation and My Action Chips board have been updated.',
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: error?.message || 'Unable to save Action Chips.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenDestination = (chip: ActionChipData) => {
    const { mode, target } = openModeFor(chip.href);
    if (mode === 'external') {
      window.open(target, '_blank', 'noopener,noreferrer');
    } else if (mode === 'internal') {
      router.push(target);
    }
  };

  const handleCreateChipClick = () => {
    setChipToEdit(null);
    setIsAddActionDialogOpen(true);
  };

  const handleEditChipClick = (chip: ActionChipData) => {
    setChipToEdit(chip);
    setIsAddActionDialogOpen(true);
  };

  const handleActionAdded = (newChip: ActionChipData) => {
    setCatalogChips((prev) => {
      const key = normalizeChipKey(newChip);
      if (prev.some((c) => normalizeChipKey(c) === key)) return prev;
      return [newChip, ...prev];
    });
    // Also place newly created custom chip into the user's draft list so it's ready to arrange
    addChipToDraft(newChip);
    if (isCustomChip(newChip)) {
      setActiveTab('custom');
    }
  };

  const handleActionEdited = (editedChip: ActionChipData) => {
    setCatalogChips((prev) => prev.map((c) => (c.id === editedChip.id ? editedChip : c)));
    setDraftUserChips((prev) => prev.map((c) => (c.id === editedChip.id ? editedChip : c)));
    setSavedUserChips((prev) => prev.map((c) => (c.id === editedChip.id ? editedChip : c)));
    window.dispatchEvent(new Event('chipsUpdated'));
  };

  const handleTrashChip = async (chipToTrash: ActionChipData) => {
    if (!user) return;
    try {
      await trashActionChips(user.uid, [chipToTrash]);
      const key = normalizeChipKey(chipToTrash);
      setCatalogChips((prev) => prev.filter((c) => normalizeChipKey(c) !== key));
      setDraftUserChips((prev) => prev.filter((c) => normalizeChipKey(c) !== key));
      setSavedUserChips((prev) => prev.filter((c) => normalizeChipKey(c) !== key));
      setTrashedCount((prev) => prev + 1);
      window.dispatchEvent(new Event('chipsUpdated'));
      toast({
        title: 'Action Chip moved to Trash',
        description: `"${resolveDisplayLabel(chipToTrash)}" has been moved to Trash.`,
        action: (
          <Button variant="link" asChild>
            <Link href="/action-manager/trash">View Trash</Link>
          </Button>
        ),
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Failed to move chip to Trash',
        description: error?.message || 'An error occurred.',
      });
    }
  };

  const ogeemoChips = React.useMemo(
    () => catalogChips.filter((chip) => !isCustomChip(chip)),
    [catalogChips]
  );

  const customChips = React.useMemo(
    () => catalogChips.filter((chip) => isCustomChip(chip)),
    [catalogChips]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredOgeemoGroups = React.useMemo(() => {
    const matchesSearch = (chip: ActionChipData) => {
      if (!normalizedQuery) return true;
      const label = resolveDisplayLabel(chip).toLowerCase();
      const raw = chipHrefRaw(chip).toLowerCase();
      return label.includes(normalizedQuery) || raw.includes(normalizedQuery);
    };

    return CATEGORY_DEFINITIONS.filter(
      (cat) => selectedCategory === 'all' || cat.key === selectedCategory
    )
      .map((cat) => {
        const chips = ogeemoChips
          .filter((chip) => resolveCategory(chip) === cat.key && matchesSearch(chip))
          .sort((a, b) => resolveDisplayLabel(a).localeCompare(resolveDisplayLabel(b)));
        return { ...cat, chips };
      })
      .filter((group) => group.chips.length > 0);
  }, [ogeemoChips, selectedCategory, normalizedQuery]);

  const filteredCustomChips = React.useMemo(() => {
    if (!normalizedQuery) return customChips;
    return customChips.filter((chip) => {
      const label = resolveDisplayLabel(chip).toLowerCase();
      const raw = chipHrefRaw(chip).toLowerCase();
      return label.includes(normalizedQuery) || raw.includes(normalizedQuery);
    });
  }, [customChips, normalizedQuery]);

  if (isLoading) {
    return (
      <div className="flex h-full min-h-[420px] w-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <LoaderCircle className="h-9 w-9 animate-spin text-[#0c6b53]" />
          <p className="text-sm text-slate-500">Loading Action Chip Library...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="flex min-h-[calc(100vh-4rem)] flex-col bg-[#F5F8F7]">
        <div className="mx-auto w-full max-w-[1440px] flex-1 px-4 pt-4 pb-8 sm:px-6">
          {/* Top navigation & page header */}
          <div className="mb-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link
                href="/action-manager"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0c6b53] hover:text-[#095340] hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to My Action Chips
              </Link>
              <div className="flex items-center gap-4 text-xs font-medium text-slate-500">
                <Link
                  href="/action-chips-info"
                  className="inline-flex items-center gap-1.5 hover:text-[#0c6b53] transition-colors"
                >
                  <Zap className="h-3.5 w-3.5 text-[#0c6b53]" />
                  Action Chip Guide
                </Link>
                <Link
                  href="/learn/guides/customize-shortcuts"
                  className="inline-flex items-center gap-1.5 hover:text-[#0c6b53] transition-colors"
                >
                  <BookOpen className="h-3.5 w-3.5 text-[#0c6b53]" />
                  Instructions
                </Link>
                <Link
                  href="/action-manager/trash"
                  className="inline-flex items-center gap-1.5 hover:text-[#0c6b53] transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Trash{trashedCount > 0 ? ` (${trashedCount})` : ''}
                </Link>
              </div>
            </div>

            <div className="mt-3 flex items-start gap-3">
              <OgeemoIcon name="manage-my-menu" className="mt-0.5 h-10 w-10 shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-bold tracking-tight text-[#0D3B32] sm:text-[26px]">
                    Action Chip Library
                  </h1>
                  <HelpTip
                    title="Action Chip Library"
                    learnHref="/learn/guides/customize-shortcuts"
                    learnLabel="Learn how to arrange Action Chips"
                  >
                    Drag Action Chips into My Action Chips on the left, reorder them top to bottom, and click Save changes to update your left navigation.
                  </HelpTip>
                </div>
                <p className="mt-0.5 text-sm text-slate-500">
                  Choose, create and arrange the Action Chips you want to use.
                </p>
              </div>
            </div>
          </div>

          {/* Two-Column Side-by-Side Workspace */}
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[330px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)]">
            {/* LEFT COLUMN: My Action Chips */}
            <section
              ref={(node) => {
                dropMyList(node);
              }}
              aria-label="My Action Chips"
              className={cn(
                'rounded-xl border border-slate-200/90 bg-white p-5 transition-colors lg:sticky lg:top-4',
                isOverMyList && 'border-[#0c6b53] bg-emerald-50/40 ring-2 ring-[#0c6b53]/25'
              )}
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-base font-bold text-[#0D3B32]">My Action Chips</h2>
                <span className="text-xs font-medium text-slate-500 tabular-nums">
                  {draftUserChips.length} {draftUserChips.length === 1 ? 'chip' : 'chips'}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <p className="text-xs text-slate-500">
                  Drag to reorder. × removes a chip.
                </p>
                <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Sort My Action Chips">
                  <button
                    type="button"
                    onClick={() => handleSortDraftChips('asc')}
                    disabled={draftUserChips.length < 2}
                    title="Sort A to Z"
                    aria-label="Sort My Action Chips A to Z"
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-600 transition-colors hover:border-[#0c6b53]/40 hover:bg-slate-50 hover:text-[#0D3B32] disabled:pointer-events-none disabled:opacity-40 whitespace-nowrap"
                  >
                    <ArrowDownAZ className="h-3.5 w-3.5" />
                    A–Z
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSortDraftChips('desc')}
                    disabled={draftUserChips.length < 2}
                    title="Sort Z to A"
                    aria-label="Sort My Action Chips Z to A"
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-600 transition-colors hover:border-[#0c6b53]/40 hover:bg-slate-50 hover:text-[#0D3B32] disabled:pointer-events-none disabled:opacity-40 whitespace-nowrap"
                  >
                    <ArrowUpZA className="h-3.5 w-3.5" />
                    Z–A
                  </button>
                </div>
              </div>

              <div className="mt-3.5 max-h-[calc(100vh-340px)] min-h-[220px] space-y-2 overflow-y-auto pr-1">
                {draftUserChips.length > 0 ? (
                  draftUserChips.map((chip, index) => (
                    <MyActionChipRow
                      key={normalizeChipKey(chip)}
                      chip={chip}
                      index={index}
                      totalCount={draftUserChips.length}
                      onMove={moveDraftChip}
                      onInsertCatalogChip={addChipToDraft}
                      onRemove={removeChipFromDraft}
                    />
                  ))
                ) : (
                  <div className="flex min-h-[180px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-5 text-center">
                    <p className="text-sm font-medium text-slate-700">No Action Chips selected</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Drag chips from Available Action Chips or click any chip on the right to add it here.
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-5 border-t border-slate-100 pt-3.5">
                <button
                  type="button"
                  onClick={handleResetToDefault}
                  className="text-xs font-semibold text-[#0c6b53] transition-colors hover:text-[#095340] hover:underline"
                >
                  Reset to default
                </button>
                <p className="mt-1.5 text-xs text-slate-400">
                  Top to bottom = left navigation order.
                </p>
              </div>
            </section>

            {/* RIGHT COLUMN: Available Action Chips */}
            <section
              aria-label="Available Action Chips"
              className="rounded-xl border border-slate-200/90 bg-white p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#0D3B32]">Available Action Chips</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Drag chips to My Action Chips or use the three-dot menu.
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={handleCreateChipClick}
                  className="h-9 rounded-lg bg-[#0c6b53] px-4 text-sm font-semibold text-white shadow-xs hover:bg-[#095340] whitespace-nowrap shrink-0"
                >
                  <Plus className="mr-1.5 h-4 w-4" />
                  Create chip
                </Button>
              </div>

              {/* OGEEMO Chips | Custom Chips tabs */}
              <div
                role="tablist"
                aria-label="Action Chip source"
                className="mt-4 flex items-center gap-6 border-b border-slate-200"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'ogeemo'}
                  onClick={() => setActiveTab('ogeemo')}
                  className={cn(
                    '-mb-px pb-2.5 text-sm transition-colors whitespace-nowrap',
                    activeTab === 'ogeemo'
                      ? 'border-b-2 border-[#0c6b53] font-semibold text-[#0D3B32]'
                      : 'font-medium text-slate-500 hover:text-slate-800'
                  )}
                >
                  OGEEMO Chips
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'custom'}
                  onClick={() => setActiveTab('custom')}
                  className={cn(
                    '-mb-px pb-2.5 text-sm transition-colors whitespace-nowrap tabular-nums',
                    activeTab === 'custom'
                      ? 'border-b-2 border-[#0c6b53] font-semibold text-[#0D3B32]'
                      : 'font-medium text-slate-500 hover:text-slate-800'
                  )}
                >
                  Custom Chips{customChips.length > 0 ? ` (${customChips.length})` : ''}
                </button>
              </div>

              {/* Search input */}
              <div className="relative mt-4">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setSearchQuery('');
                  }}
                  placeholder="Search Action Chips"
                  aria-label="Search Action Chips"
                  className="h-10 rounded-lg border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-800 placeholder:text-slate-400 focus-visible:ring-[#0c6b53]/30"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Category filter buttons (OGEEMO Chips tab) */}
              {activeTab === 'ogeemo' && (
                <div
                  role="group"
                  aria-label="Filter Action Chips by category"
                  className="mt-3 flex flex-wrap items-center gap-1.5"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('all')}
                    aria-pressed={selectedCategory === 'all'}
                    className={cn(
                      'rounded-md border px-2.5 py-1 text-xs transition-colors whitespace-nowrap',
                      selectedCategory === 'all'
                        ? 'border-[#0c6b53] bg-[#E8F5F0] font-semibold text-[#0c6b53]'
                        : 'border-slate-200 bg-white font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    )}
                  >
                    All
                  </button>
                  {CATEGORY_DEFINITIONS.map((cat) => (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => setSelectedCategory(cat.key)}
                      aria-pressed={selectedCategory === cat.key}
                      className={cn(
                        'rounded-md border px-2.5 py-1 text-xs transition-colors whitespace-nowrap',
                        selectedCategory === cat.key
                          ? 'border-[#0c6b53] bg-[#E8F5F0] font-semibold text-[#0c6b53]'
                          : 'border-slate-200 bg-white font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      )}
                    >
                      {cat.filterLabel}
                    </button>
                  ))}
                </div>
              )}

              {/* Catalog content */}
              <div className="mt-5">
                {activeTab === 'ogeemo' ? (
                  filteredOgeemoGroups.length > 0 ? (
                    <div className="space-y-6">
                      {filteredOgeemoGroups.map((group) => (
                        <div key={group.key}>
                          <h3 className="mb-2.5 text-sm font-bold text-[#0D3B32]">
                            {group.sectionTitle}
                          </h3>
                          <div className="flex flex-wrap gap-2.5">
                            {group.chips.map((chip) => (
                              <CatalogChipTile
                                key={chip.id}
                                chip={chip}
                                isSelected={selectedKeys.has(normalizeChipKey(chip))}
                                isCustom={false}
                                onToggle={toggleChipInDraft}
                                onOpen={handleOpenDestination}
                              />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 py-12 text-center">
                      <p className="text-sm font-medium text-slate-700">
                        No Action Chips match &ldquo;{searchQuery.trim()}&rdquo;.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setSelectedCategory('all');
                        }}
                        className="mt-2 text-xs font-semibold text-[#0c6b53] hover:underline"
                      >
                        Clear search and filters
                      </button>
                    </div>
                  )
                ) : filteredCustomChips.length > 0 ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-2.5">
                      {filteredCustomChips.map((chip) => (
                        <CatalogChipTile
                          key={chip.id}
                          chip={chip}
                          isSelected={selectedKeys.has(normalizeChipKey(chip))}
                          isCustom={true}
                          onToggle={toggleChipInDraft}
                          onEdit={handleEditChipClick}
                          onTrash={handleTrashChip}
                          onOpen={handleOpenDestination}
                        />
                      ))}
                    </div>
                    {trashedCount > 0 && (
                      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                        <span>
                          You have {trashedCount} deleted custom {trashedCount === 1 ? 'chip' : 'chips'} in Trash.
                        </span>
                        <Link
                          href="/action-manager/trash"
                          className="font-semibold text-[#0c6b53] hover:underline"
                        >
                          Open Trash
                        </Link>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-6 py-12 text-center">
                    <p className="text-sm font-semibold text-slate-800">
                      {normalizedQuery
                        ? `No Custom Chips match "${searchQuery.trim()}".`
                        : 'No Custom Chips yet'}
                    </p>
                    <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                      Create custom Action Chips to link directly to external tools like banking portals, court filing systems, or favorite Ogeemo pages.
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                      <Button
                        type="button"
                        onClick={handleCreateChipClick}
                        className="h-9 rounded-lg bg-[#0c6b53] px-4 text-sm font-semibold text-white hover:bg-[#095340]"
                      >
                        <Plus className="mr-1.5 h-4 w-4" />
                        Create chip
                      </Button>
                      {trashedCount > 0 && (
                        <Button asChild variant="outline" className="h-9 text-xs">
                          <Link href="/action-manager/trash">
                            <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                            View Trash ({trashedCount})
                          </Link>
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>

        {/* Sticky bottom save bar */}
        <footer className="sticky bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur-xs">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
            <p
              className={cn(
                'text-sm',
                hasUnsavedChanges ? 'font-medium text-[#0D3B32]' : 'text-slate-500'
              )}
              aria-live="polite"
            >
              {hasUnsavedChanges
                ? 'Unsaved changes — changes appear in your left navigation when you save.'
                : 'Changes appear in your left navigation when you save.'}
            </p>
            <div className="flex items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={handleCancel}
                disabled={isSaving}
                className="h-9 rounded-lg border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleSaveChanges}
                disabled={isSaving}
                className="h-9 rounded-lg bg-[#0c6b53] px-5 text-sm font-semibold text-white shadow-xs hover:bg-[#095340]"
              >
                {isSaving ? (
                  <>
                    <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Save changes'
                )}
              </Button>
            </div>
          </div>
        </footer>
      </div>

      <AddActionDialog
        isOpen={isAddActionDialogOpen}
        onOpenChange={setIsAddActionDialogOpen}
        onActionAdded={handleActionAdded}
        onActionEdited={handleActionEdited}
        chipToEdit={chipToEdit}
        existingChips={catalogChips}
      />
    </>
  );
}
