'use client';

import { useEffect, useState } from 'react';
import { UserListView } from '@/components/data/data-view';
import { useAuth } from '@/context/auth-context';
import { getUserProfile, type UserProfile } from '@/core/user-profile-service';
import {
  LoaderCircle,
  ShieldAlert,
  ChevronLeft,
  Building2,
  SwitchCamera,
  ShieldCheck,
  FolderLock,
  ArrowRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import Link from 'next/link';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export default function UserManagerPage() {
  const { user } = useAuth();
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isInfoOpen, setIsInfoOpen] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function loadProfile() {
      if (user) {
        try {
          const profile = await getUserProfile(user.uid);
          if (isMounted) setUserProfile(profile);
        } catch (error) {
          console.error('Failed to load user profile', error);
        }
      }
      if (isMounted) setIsLoading(false);
    }
    void loadProfile();
    return () => {
      isMounted = false;
    };
  }, [user]);

  if (isLoading) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8">
        <LoaderCircle className="h-8 w-8 animate-spin text-[#0c6b53]" />
      </div>
    );
  }

  if (
    !userProfile ||
    (userProfile.accessLevel !== 'org_admin' && userProfile.accessLevel !== 'super_admin')
  ) {
    return (
      <div className="mx-auto flex h-full w-full max-w-lg flex-col items-center justify-center px-4 py-12 text-center">
        <div className="w-full rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100">
              Restricted Area
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              You are not authorized to access this page. User Manager is reserved for workspace administrators.
            </p>
          </div>
          <Button
            asChild
            variant="outline"
            className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 px-5 text-sm font-medium"
          >
            <Link href="/event-manager">
              <ChevronLeft className="mr-1.5 h-4 w-4" />
              Return to Activity Manager
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <Dialog open={isInfoOpen} onOpenChange={setIsInfoOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto rounded-2xl border-slate-200/85 dark:border-slate-800">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5">
                <OgeemoIcon name="user-manager" className="h-7 w-7" framed={false} />
              </div>
              <div>
                <DialogTitle className="text-xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100">
                  How User Manager handles multi-tenancy
                </DialogTitle>
                <DialogDescription className="text-sm text-slate-500 dark:text-slate-400">
                  How Ogeemo isolates company workspaces, memberships, and role-based access.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-4 pt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <div className="rounded-xl border border-slate-200/85 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4">
              <div className="mb-1.5 flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                <Building2 className="h-4 w-4 text-[#0c6b53] dark:text-emerald-400" />
                One tenant = one company workspace
              </div>
              <p>
                Ogeemo is organized around a <strong className="text-slate-900 dark:text-slate-100">tenant</strong>, which represents one company or organization. Each tenant is a separate silo of data, users, permissions, and company settings. Users in one tenant cannot see data from another tenant unless they explicitly belong to both and switch into the desired tenant context.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200/85 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4">
                <div className="mb-1.5 flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                  <OgeemoIcon name="user-manager" className="h-4 w-4" framed={false} />
                  A user can belong to multiple tenants
                </div>
                <p>
                  One person can be a member of more than one company workspace. The user profile stays as one identity, while the active company context changes based on the tenant they choose—ideal for consultants, bookkeepers, or multi-entity owners.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/85 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4">
                <div className="mb-1.5 flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                  <SwitchCamera className="h-4 w-4 text-[#0c6b53] dark:text-emerald-400" />
                  Switching is always intentional
                </div>
                <p>
                  When a user has access to more than one tenant, they can switch workspaces from the user menu. The app updates the active org context and reissues the session so every query resolves strictly against the selected tenant.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/85 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4">
              <div className="mb-1.5 flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                <ShieldCheck className="h-4 w-4 text-[#0c6b53] dark:text-emerald-400" />
                Roles are evaluated per tenant
              </div>
              <p>
                A user&apos;s role is scoped to the selected tenant. Someone can be an admin in one company and a viewer in another, and permissions are enforced strictly within that tenant boundary.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/85 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4">
              <div className="mb-1.5 flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                <FolderLock className="h-4 w-4 text-[#0c6b53] dark:text-emerald-400" />
                Data isolation remains strict
              </div>
              <p>
                Firestore and tenant rules keep each company&apos;s records isolated by organization ID. Cross-tenant data leakage is blocked by the tenant boundary, and the app only reads and writes records for the active workspace.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/85 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4">
              <div className="mb-1.5 flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                <ArrowRight className="h-4 w-4 text-[#0c6b53] dark:text-emerald-400" />
                Recommended setup for multi-company clients
              </div>
              <p>
                Use one user identity with multiple tenant memberships and the workspace switcher. The user logs in once, then chooses which company to work in—cleaner and safer than creating duplicate accounts or mixing company data.
              </p>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsInfoOpen(false)}
                className="h-9 rounded-lg border-slate-200/90 dark:border-slate-700"
              >
                Close
              </Button>
              <Button
                asChild
                className="h-9 rounded-lg bg-[#0c6b53] hover:bg-[#095542] text-white font-medium"
              >
                <Link href="/learn/guides/user-manager">Open full instructions page</Link>
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <UserListView onOpenHelp={() => setIsInfoOpen(true)} />
    </>
  );
}
