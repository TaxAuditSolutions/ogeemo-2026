'use client';

import React, { useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import {
  getUserProfile,
  resolveFieldAppView,
  type FieldAppViewMode,
  type UserProfile,
} from '@/core/user-profile-service';
import { EmployeeWorkdayView } from './employee-workday-view';
import { ManagementFieldView } from './management-field-view';

export function FieldAppWorkspace() {
  const { user, accessLevel, loading: authLoading } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isResolvingView, setIsResolvingView] = useState(true);
  const [activeView, setActiveView] = useState<FieldAppViewMode | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function resolveInitialView() {
      if (authLoading) return;
      if (!user) {
        setIsResolvingView(false);
        return;
      }

      setIsResolvingView(true);
      try {
        const userProf = await getUserProfile(user.uid).catch(() => null);
        if (cancelled) return;
        setProfile(userProf);
        const resolved = resolveFieldAppView(userProf, accessLevel);
        setActiveView((prev) => prev ?? resolved);
      } finally {
        if (!cancelled) {
          setIsResolvingView(false);
        }
      }
    }

    void resolveInitialView();
    return () => {
      cancelled = true;
    };
  }, [accessLevel, authLoading, user]);

  if (authLoading || isResolvingView || !activeView) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[#f4f8f6] dark:bg-slate-950">
        <LoaderCircle className="h-9 w-9 animate-spin text-[#0c6b53]" />
      </div>
    );
  }

  const resolvedDefault = resolveFieldAppView(profile, accessLevel);
  const isAdmin = accessLevel === 'super_admin' || accessLevel === 'org_admin';
  const canUseManagementView = isAdmin || resolvedDefault === 'management';

  if (activeView === 'management' && canUseManagementView) {
    return <ManagementFieldView onSwitchToEmployee={() => setActiveView('employee')} />;
  }

  return (
    <EmployeeWorkdayView
      canSwitchToManagement={canUseManagementView}
      onSwitchToManagement={canUseManagementView ? () => setActiveView('management') : undefined}
    />
  );
}
