'use client';

import {
  MoreHorizontal,
  Plus,
  LoaderCircle,
  Trash2,
  Pencil,
  KeyRound,
  UserPlus,
  Search,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { OgeemoIcon, OgeemoInfoIcon as Info } from '@/components/icons/ogeemo-icons';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { AddUserDialog } from './add-user-dialog';
import { ChangePasswordDialog } from './change-password-dialog';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { getUsers, deleteUserProfile, type UserProfile } from '@/core/user-profile-service';
import { getOrganizationsByIds } from '@/core/organization-service';
import { ROLE_LABELS, type AccessLevel } from '@/core/rbac';
import { format } from 'date-fns';
import { addWorker, updateWorker } from '@/services/payroll-service';
import { getContacts } from '@/services/contact-service';
import { cn } from '@/lib/utils';

type RoleFilter = 'all' | 'admins' | 'editor' | 'viewer';

function formatRoleLabel(level?: string | null): string {
  if (!level || level === 'none') return 'No access';
  if (level in ROLE_LABELS) {
    return ROLE_LABELS[level as AccessLevel];
  }
  return level.replace(/_/g, ' ');
}

function roleBadgeClass(level?: string | null): string {
  switch (level) {
    case 'super_admin':
    case 'org_admin':
      return 'bg-[#e6f4ee] text-[#0c6b53] dark:bg-emerald-950/60 dark:text-emerald-300';
    case 'editor':
      return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200';
    case 'viewer':
      return 'bg-slate-100 text-slate-600 dark:bg-slate-800/80 dark:text-slate-300';
    default:
      return 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300';
  }
}

interface UserListViewProps {
  onOpenHelp?: () => void;
}

export function UserListView({ onOpenHelp }: UserListViewProps = {}) {
  const [isAddUserDialogOpen, setIsAddUserDialogOpen] = useState(false);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [orgNamesById, setOrgNamesById] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');

  const { user } = useAuth();
  const { toast } = useToast();

  const [userToEdit, setUserToEdit] = useState<UserProfile | null>(null);
  const [userToDelete, setUserToDelete] = useState<UserProfile | null>(null);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [userForPasswordChange, setUserForPasswordChange] = useState<UserProfile | null>(null);

  const loadUsers = useCallback(async () => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const fetchedUsers = await getUsers();
      setUsers(fetchedUsers);
      const orgIds = fetchedUsers.map((u) => u.orgId).filter((id): id is string => !!id);
      setOrgNamesById(await getOrganizationsByIds(orgIds));
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Failed to load users', description: e.message });
    } finally {
      setIsLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const adminCount = useMemo(
    () =>
      users.filter((u) => u.accessLevel === 'super_admin' || u.accessLevel === 'org_admin').length,
    [users],
  );

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter === 'admins') {
        if (u.accessLevel !== 'super_admin' && u.accessLevel !== 'org_admin') return false;
      } else if (roleFilter !== 'all') {
        if (u.accessLevel !== roleFilter) return false;
      }
      if (!q) return true;
      const orgName = u.orgId ? orgNamesById[u.orgId] || u.orgId : '';
      return (
        (u.displayName || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.employeeNumber || '').toLowerCase().includes(q) ||
        orgName.toLowerCase().includes(q)
      );
    });
  }, [users, searchQuery, roleFilter, orgNamesById]);

  const handleEdit = (profile: UserProfile) => {
    setUserToEdit(profile);
    setIsAddUserDialogOpen(true);
  };

  // One-onboarding model (people-model.md): connect an existing login to a
  // Worker record so the person becomes assignable in the Activity Manager.
  const handleAddToWorkers = async (profile: UserProfile) => {
    try {
      const email = (profile.email || '').trim().toLowerCase();
      if (!email) {
        toast({
          variant: 'destructive',
          title: 'No email',
          description: 'This user has no email address to link an Employee record.',
        });
        return;
      }
      const contacts = await getContacts();
      const existing = contacts.find((c) => c.email && c.email.toLowerCase() === email);
      if (existing?.workerType) {
        toast({
          title: 'Already an Employee',
          description: `${existing.name} is already in the Employees list.`,
        });
        return;
      }
      if (existing) {
        await updateWorker(existing.id, { workerType: 'employee' });
      } else {
        await addWorker({
          name: profile.displayName || email,
          email: profile.email,
          employeeNumber: profile.employeeNumber || '',
          workerType: 'employee',
          payType: 'salary',
          payRate: 0,
          userId: user?.uid || profile.id,
          folderId: '',
        });
      }
      toast({
        title: 'Added to Employees',
        description: `${profile.displayName || email} can now be assigned work in the Activity Manager.`,
      });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to add worker', description: error.message });
    }
  };

  const handleDelete = (profile: UserProfile) => {
    setUserToDelete(profile);
  };

  const handleConfirmDelete = async () => {
    if (!userToDelete) return;
    try {
      await deleteUserProfile(userToDelete.id);
      toast({ title: 'User profile deleted' });
      void loadUsers();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Delete Failed', description: error.message });
    } finally {
      setUserToDelete(null);
    }
  };

  const handleChangePassword = (profile: UserProfile) => {
    setUserForPasswordChange(profile);
    setIsChangePasswordOpen(true);
  };

  return (
    <>
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
        {/* Header lockup matching Ogeemo Projects, Activity Manager & Tenant Management */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <OgeemoIcon name="user-manager" className="h-10 w-10" framed={false} />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                User Manager
              </h1>
              <p className="mt-0.5 text-sm sm:text-base text-slate-500 dark:text-slate-400">
                Manage team accounts, roles, and workspace permissions.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {!isLoading && (
              <div className="flex items-center gap-2 text-sm tabular-nums text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {users.length} {users.length === 1 ? 'user' : 'users'}
                </span>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span className="font-medium text-[#0c6b53] dark:text-emerald-400">
                  {adminCount} {adminCount === 1 ? 'admin' : 'admins'}
                </span>
              </div>
            )}

            {onOpenHelp ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenHelp}
                aria-label="Open user manager guide"
                className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-[#0c6b53]/40 hover:text-[#0c6b53] whitespace-nowrap"
              >
                <Info className="mr-1.5 h-4 w-4" />
                Guide
              </Button>
            ) : (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-[#0c6b53]/40 hover:text-[#0c6b53] whitespace-nowrap"
              >
                <Link href="/learn/guides/user-manager">
                  <Info className="mr-1.5 h-4 w-4" />
                  Guide
                </Link>
              </Button>
            )}

            <Button
              type="button"
              onClick={() => {
                setUserToEdit(null);
                setIsAddUserDialogOpen(true);
              }}
              className="h-10 rounded-lg bg-[#0c6b53] hover:bg-[#095542] text-white px-4 text-sm font-semibold whitespace-nowrap"
            >
              <Plus className="mr-1.5 h-4 w-4" /> Add user
            </Button>
          </div>
        </header>

        {/* Single-Elevation Team Accounts Card */}
        <section className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 px-5 py-4 sm:px-7">
            <div>
              <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Authenticated Users
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Review and manage user accounts, access levels, and app visibility.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search users..."
                  aria-label="Search users"
                  className="h-9 w-full sm:w-52 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950/60 pl-8 text-sm"
                />
              </div>

              <div
                role="group"
                aria-label="Filter by role"
                className="flex items-center gap-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5"
              >
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'admins', label: 'Admins' },
                    { id: 'editor', label: 'Editors' },
                    { id: 'viewer', label: 'Viewers' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRoleFilter(tab.id)}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap',
                      roleFilter === tab.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100',
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {isLoading ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-4 px-5 py-4 sm:px-7 animate-pulse"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-4 w-16 rounded bg-slate-100 dark:bg-slate-800" />
                    <div className="space-y-1.5">
                      <div className="h-4 w-36 rounded bg-slate-200/80 dark:bg-slate-800" />
                      <div className="h-3 w-48 rounded bg-slate-100 dark:bg-slate-800/70" />
                    </div>
                  </div>
                  <div className="h-6 w-20 rounded-full bg-slate-100 dark:bg-slate-800" />
                </div>
              ))}
            </div>
          ) : users.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400">
                <Users className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  No users found
                </p>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-sm">
                  Add your first team member to grant them access to this workspace.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setUserToEdit(null);
                  setIsAddUserDialogOpen(true);
                }}
                className="mt-1 rounded-lg bg-[#0c6b53] hover:bg-[#095542] text-white"
              >
                <Plus className="mr-1.5 h-4 w-4" /> Add user
              </Button>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                No matching users
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Try a different search term or reset the role filter.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchQuery('');
                  setRoleFilter('all');
                }}
                className="mt-1 h-8 rounded-lg text-xs"
              >
                Clear filters
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-slate-200/80 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 hover:bg-[#eef5f2] dark:hover:bg-emerald-950/35">
                    <TableHead className="pl-5 sm:pl-7 text-xs font-semibold text-[#23433a] dark:text-emerald-200">
                      User ID
                    </TableHead>
                    <TableHead className="text-xs font-semibold text-[#23433a] dark:text-emerald-200">
                      Name
                    </TableHead>
                    <TableHead className="text-xs font-semibold text-[#23433a] dark:text-emerald-200">
                      Email
                    </TableHead>
                    <TableHead className="text-xs font-semibold text-[#23433a] dark:text-emerald-200">
                      Organization
                    </TableHead>
                    <TableHead className="text-xs font-semibold text-[#23433a] dark:text-emerald-200">
                      Access level
                    </TableHead>
                    <TableHead className="text-xs font-semibold text-[#23433a] dark:text-emerald-200">
                      Sidebar access
                    </TableHead>
                    <TableHead className="hidden lg:table-cell text-xs font-semibold text-[#23433a] dark:text-emerald-200">
                      Created
                    </TableHead>
                    <TableHead className="pr-5 sm:pr-7 text-right text-xs font-semibold text-[#23433a] dark:text-emerald-200">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredUsers.map((userProfile) => (
                    <TableRow
                      key={userProfile.id}
                      className="border-0 transition-colors hover:bg-emerald-50/35 dark:hover:bg-emerald-950/20"
                    >
                      <TableCell className="pl-5 sm:pl-7 py-3.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {userProfile.employeeNumber || userProfile.id.slice(0, 8)}
                      </TableCell>
                      <TableCell className="py-3.5 font-semibold text-slate-900 dark:text-slate-100">
                        {userProfile.displayName || '—'}
                      </TableCell>
                      <TableCell className="py-3.5 text-sm text-slate-600 dark:text-slate-300">
                        {userProfile.email}
                      </TableCell>
                      <TableCell className="py-3.5 text-sm text-slate-500 dark:text-slate-400">
                        {userProfile.orgId
                          ? orgNamesById[userProfile.orgId] || userProfile.orgId
                          : 'Unassigned'}
                      </TableCell>
                      <TableCell className="py-3.5">
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
                            roleBadgeClass(userProfile.accessLevel),
                          )}
                        >
                          {formatRoleLabel(userProfile.accessLevel)}
                        </span>
                      </TableCell>
                      <TableCell className="py-3.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                        {userProfile.sidebarAccess?.mode === 'allowlist'
                          ? 'Custom'
                          : userProfile.sidebarAccess?.mode === 'blocklist'
                            ? 'Restricted'
                            : 'Default'}
                      </TableCell>
                      <TableCell className="hidden lg:table-cell py-3.5 text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {userProfile.createdAt
                          ? format(new Date(userProfile.createdAt.toDate()), 'MMM d, yyyy')
                          : '—'}
                      </TableCell>
                      <TableCell className="pr-5 sm:pr-7 py-3.5 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              aria-label={`Manage ${userProfile.displayName || userProfile.email}`}
                              className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-48">
                            <DropdownMenuLabel className="text-xs font-medium text-slate-500">
                              User actions
                            </DropdownMenuLabel>
                            <DropdownMenuItem onSelect={() => handleEdit(userProfile)}>
                              <Pencil className="mr-2 h-4 w-4" /> Edit profile
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => handleChangePassword(userProfile)}>
                              <KeyRound className="mr-2 h-4 w-4" /> Change password
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => handleAddToWorkers(userProfile)}>
                              <UserPlus className="mr-2 h-4 w-4" /> Add to employees
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onSelect={() => handleDelete(userProfile)}
                              className="text-rose-600 focus:text-rose-600 dark:text-rose-400"
                            >
                              <Trash2 className="mr-2 h-4 w-4" /> Delete profile
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </section>
      </div>

      <AddUserDialog
        isOpen={isAddUserDialogOpen}
        onOpenChange={(open) => {
          setIsAddUserDialogOpen(open);
          if (!open) setUserToEdit(null);
        }}
        onUserAdded={loadUsers}
        userToEdit={userToEdit}
      />

      <ChangePasswordDialog
        isOpen={isChangePasswordOpen}
        onOpenChange={setIsChangePasswordOpen}
        user={userForPasswordChange}
        onPasswordChanged={loadUsers}
      />

      <AlertDialog open={!!userToDelete} onOpenChange={() => setUserToDelete(null)}>
        <AlertDialogContent className="rounded-2xl border-slate-200/85 dark:border-slate-800 sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100">
              Delete User Profile
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              This will delete the profile record for{' '}
              <strong className="font-semibold text-slate-900 dark:text-slate-100">
                {userToDelete?.displayName || userToDelete?.email}
              </strong>
              . It will not delete their authenticated login account.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 px-5">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              className="h-10 rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-5 font-semibold"
            >
              Delete profile
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
