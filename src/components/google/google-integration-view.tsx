'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  ArrowDownAZ,
  ArrowUpZA,
  Save,
  X,
  RefreshCw,
  ExternalLink,
  CheckCircle2,
  LogOut,
  AlertCircle,
  FolderOpen,
  Search,
} from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { getUserProfile, updateUserProfile } from '@/core/user-profile-service';
import { DraggableAppButton } from './DraggableAppButton';
import Link from 'next/link';
import { allApps, type GoogleApp } from '@/lib/google-apps';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { GoogleSignInButton } from '@/components/google/google-sign-in-button';
import { DriveTypeIcon } from '@/components/files/google-workspace-browser-dialog';
import {
  GoogleDocsIcon,
  GoogleDriveIcon,
  GoogleSheetsIcon,
  GoogleSlidesIcon,
} from '@/components/google/google-app-icons';
import {
  createDriveWorkspaceItem,
  getDriveFileTypeLabel,
  GoogleWorkspaceAuthError,
  listDriveItems,
  type GoogleDriveItem,
  type WorkspaceCreateKind,
} from '@/lib/google-drive-api';

export function GoogleIntegrationView() {
  const [apps, setApps] = useState<GoogleApp[]>(allApps);
  const [savedOrderNames, setSavedOrderNames] = useState<string[]>(allApps.map((app) => app.name));
  const [appFilter, setAppFilter] = useState('');
  const [isSavingOrder, setIsSavingOrder] = useState(false);

  const [recentDriveFiles, setRecentDriveFiles] = useState<GoogleDriveItem[]>([]);
  const [isLoadingDrive, setIsLoadingDrive] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isQuickCreating, setIsQuickCreating] = useState<WorkspaceCreateKind | null>(null);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [needsReauth, setNeedsReauth] = useState(false);

  const { user, accessToken, connectGoogleWorkspace, clearGoogleAccessToken } = useAuth();
  const { toast } = useToast();

  useEffect(() => {
    async function loadOrder() {
      if (user) {
        const profile = await getUserProfile(user.uid);
        const savedOrder = profile?.preferences?.googleAppsOrder;
        if (savedOrder && savedOrder.length > 0) {
          const orderedApps = savedOrder
            .map((name: string) => allApps.find((app: GoogleApp) => app.name === name))
            .filter((app: GoogleApp | undefined): app is GoogleApp => Boolean(app));
          const remainingApps = allApps.filter((app: GoogleApp) => !savedOrder.includes(app.name));
          const combined = [...orderedApps, ...remainingApps];
          setApps(combined);
          setSavedOrderNames(combined.map((a) => a.name));
        } else {
          setApps(allApps);
          setSavedOrderNames(allApps.map((a) => a.name));
        }
      }
    }
    loadOrder();
  }, [user]);

  const hasUnsavedOrder = useMemo(() => {
    if (apps.length !== savedOrderNames.length) return true;
    return apps.some((app, idx) => app.name !== savedOrderNames[idx]);
  }, [apps, savedOrderNames]);

  const normalizedFilter = appFilter.trim().toLowerCase();
  const displayedApps = useMemo(() => {
    if (!normalizedFilter) return apps;
    return apps.filter((app) => app.name.toLowerCase().includes(normalizedFilter));
  }, [apps, normalizedFilter]);

  const loadRecentDriveFiles = useCallback(async () => {
    if (!accessToken) {
      setRecentDriveFiles([]);
      return;
    }
    setIsLoadingDrive(true);
    setDriveError(null);
    setNeedsReauth(false);
    try {
      const result = await listDriveItems(accessToken, { pageSize: 8 });
      setRecentDriveFiles(result.files);
    } catch (error: any) {
      if (error instanceof GoogleWorkspaceAuthError) {
        clearGoogleAccessToken();
        setNeedsReauth(true);
        setDriveError(error.message);
      } else {
        setDriveError(error?.message || 'Unable to load recent files from Google Drive.');
      }
    } finally {
      setIsLoadingDrive(false);
    }
  }, [accessToken, clearGoogleAccessToken]);

  useEffect(() => {
    if (accessToken) {
      loadRecentDriveFiles();
    } else {
      setRecentDriveFiles([]);
    }
  }, [accessToken, loadRecentDriveFiles]);

  const handleConnect = async () => {
    if (isConnecting) return;
    setIsConnecting(true);
    setDriveError(null);
    setNeedsReauth(false);
    try {
      const token = await connectGoogleWorkspace();
      if (!token) {
        setDriveError('Google sign-in was closed before finishing. Click Sign in with Google to try again.');
        return;
      }
      toast({
        title: 'Google Workspace Connected',
        description: 'Your live Google Drive files and quick-create tools are now active.',
      });
    } catch (error: any) {
      const code = error?.code;
      if (code === 'auth/popup-blocked') {
        setDriveError('Your browser blocked the Google sign-in pop-up. Please allow pop-ups and try again.');
      } else {
        setDriveError(error?.message || 'Could not connect Google Workspace. Please try again.');
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const handleQuickCreate = async (kind: WorkspaceCreateKind) => {
    if (!accessToken) return;
    setIsQuickCreating(kind);
    const defaultTitles: Record<WorkspaceCreateKind, string> = {
      doc: `Ogeemo Document - ${new Date().toLocaleDateString()}`,
      sheet: `Ogeemo Sheet - ${new Date().toLocaleDateString()}`,
      slide: `Ogeemo Presentation - ${new Date().toLocaleDateString()}`,
      folder: `Ogeemo Folder - ${new Date().toLocaleDateString()}`,
    };
    try {
      const created = await createDriveWorkspaceItem(accessToken, {
        name: defaultTitles[kind],
        kind,
      });
      toast({
        title: 'Created in Google Drive',
        description: `"${created.name}" is ready in your Google Drive.`,
      });
      window.open(created.webViewLink, '_blank', 'noopener,noreferrer');
      loadRecentDriveFiles();
    } catch (error: any) {
      if (error instanceof GoogleWorkspaceAuthError) {
        clearGoogleAccessToken();
        setNeedsReauth(true);
        setDriveError(error.message);
      } else {
        toast({
          variant: 'destructive',
          title: 'Creation Failed',
          description: error?.message || 'Could not create file in Google Drive.',
        });
      }
    } finally {
      setIsQuickCreating(null);
    }
  };

  const handleSort = (direction: 'asc' | 'desc') => {
    setApps((prev) =>
      [...prev].sort((a, b) =>
        direction === 'asc' ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name)
      )
    );
  };

  const handleSaveOrder = async () => {
    if (!user || isSavingOrder) return;
    setIsSavingOrder(true);
    try {
      const orderToSave = apps.map((app) => app.name);
      const profile = await getUserProfile(user.uid);
      await updateUserProfile(user.uid, user.email || '', {
        ...profile,
        preferences: { ...profile?.preferences, googleAppsOrder: orderToSave },
      });
      setSavedOrderNames(orderToSave);
      toast({ title: 'App Order Saved' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: error.message });
    } finally {
      setIsSavingOrder(false);
    }
  };

  const moveApp = useCallback((dragIndex: number, hoverIndex: number) => {
    setApps((prev) => {
      const newApps = [...prev];
      const [draggedItem] = newApps.splice(dragIndex, 1);
      newApps.splice(hoverIndex, 0, draggedItem);
      return newApps;
    });
  }, []);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      {/* Standalone Header Lockup */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <OgeemoIcon name="google-apps" className="h-10 w-10" framed={false} />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
              Google Apps &amp; Workspace
            </h1>
            <p className="mt-0.5 text-sm sm:text-base text-slate-500 dark:text-slate-400">
              Launch Google Workspace apps in one click or connect Google Drive to manage live files.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-9 rounded-lg border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Link href="/document-manager">
              <FolderOpen className="mr-2 h-4 w-4 text-[#0c6b53] dark:text-emerald-400" />
              Document Manager
            </Link>
          </Button>
          <Button
            asChild
            variant="ghost"
            size="icon"
            className="h-9 w-9 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <Link href="/co-pilot" title="Back to Ogeemo Co-Pilot">
              <X className="h-5 w-5" />
              <span className="sr-only">Back to Ogeemo Co-Pilot</span>
            </Link>
          </Button>
        </div>
      </header>

      {/* Quick Workspace Shortcuts (Action Chip Style) */}
      <section
        aria-label="Quick Workspace Shortcuts"
        className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
      >
        <div className="flex flex-col gap-3 border-b border-slate-200/80 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-[#23433a] dark:text-emerald-200">
              Quick Workspace Shortcuts
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Drag any Google App chip into your preferred order, then save.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-44">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <Input
                value={appFilter}
                onChange={(e) => setAppFilter(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setAppFilter('');
                }}
                placeholder="Filter apps..."
                aria-label="Filter Google apps"
                className="h-8 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-7 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
              />
              {appFilter && (
                <button
                  type="button"
                  onClick={() => setAppFilter('')}
                  aria-label="Clear filter"
                  className="absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleSort('asc')}
                className="h-8 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <ArrowDownAZ className="mr-1.5 h-3.5 w-3.5" />
                A–Z
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleSort('desc')}
                className="h-8 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <ArrowUpZA className="mr-1.5 h-3.5 w-3.5" />
                Z–A
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleSaveOrder}
                disabled={isSavingOrder || !user}
                className={
                  hasUnsavedOrder
                    ? 'h-8 rounded-lg bg-[#0c6b53] px-3 text-xs font-semibold text-white hover:bg-[#095542] whitespace-nowrap'
                    : 'h-8 rounded-lg border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap'
                }
              >
                <Save className="mr-1.5 h-3.5 w-3.5" />
                {isSavingOrder ? 'Saving...' : 'Save Order'}
              </Button>
            </div>
          </div>
        </div>

        <div className="p-5">
          {displayedApps.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {displayedApps.map((app, index) => (
                <DraggableAppButton
                  key={app.name}
                  app={app}
                  index={index}
                  moveApp={moveApp}
                  draggable={!normalizedFilter}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 py-10 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No Google apps match &ldquo;{appFilter.trim()}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => setAppFilter('')}
                className="mt-2 text-xs font-semibold text-[#0c6b53] dark:text-emerald-400 hover:underline"
              >
                Show all apps
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Google Drive Connection & Recent Files */}
      <section
        aria-label="Google Drive Integration"
        className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xs">
              <GoogleDriveIcon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#23433a] dark:text-emerald-200">
                Google Drive Workspace
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Create Docs, Sheets, and Slides or open recent Drive files directly from Ogeemo.
              </p>
            </div>
          </div>

          {accessToken && (
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                onClick={loadRecentDriveFiles}
                disabled={isLoadingDrive}
              >
                <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isLoadingDrive ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-lg border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                onClick={() => {
                  clearGoogleAccessToken();
                  toast({ title: 'Disconnected from Google Workspace' });
                }}
              >
                <LogOut className="mr-1.5 h-3.5 w-3.5" />
                Disconnect
              </Button>
            </div>
          )}
        </div>

        <div className="p-5 space-y-4">
          {!accessToken ? (
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-6 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
                <GoogleDriveIcon className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Connect Your Google Workspace
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Sign in with Google to view your recent Google Drive files and create live Google Docs, Google Sheets, and Google Slides straight from Ogeemo.
                </p>
              </div>
              {driveError && (
                <div className="mx-auto max-w-md flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-left text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{driveError}</span>
                </div>
              )}
              <div className="flex justify-center pt-1">
                <GoogleSignInButton onClick={handleConnect} isLoading={isConnecting} />
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/80 dark:border-emerald-900/70 bg-emerald-50/60 dark:bg-emerald-950/35 px-3.5 py-2.5 text-xs text-emerald-900 dark:text-emerald-200">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="font-semibold">Google Workspace Connected</span>
                  {user?.email && <span className="opacity-80">({user.email})</span>}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 justify-start gap-2.5 rounded-xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#0c6b53]/40 hover:bg-slate-50 dark:hover:bg-slate-800/70"
                  onClick={() => handleQuickCreate('doc')}
                  disabled={isQuickCreating !== null}
                >
                  <GoogleDocsIcon className="h-5 w-5" />
                  <span className="font-medium">
                    {isQuickCreating === 'doc' ? 'Creating...' : 'New Google Doc'}
                  </span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 justify-start gap-2.5 rounded-xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#0c6b53]/40 hover:bg-slate-50 dark:hover:bg-slate-800/70"
                  onClick={() => handleQuickCreate('sheet')}
                  disabled={isQuickCreating !== null}
                >
                  <GoogleSheetsIcon className="h-5 w-5" />
                  <span className="font-medium">
                    {isQuickCreating === 'sheet' ? 'Creating...' : 'New Google Sheet'}
                  </span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 justify-start gap-2.5 rounded-xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#0c6b53]/40 hover:bg-slate-50 dark:hover:bg-slate-800/70"
                  onClick={() => handleQuickCreate('slide')}
                  disabled={isQuickCreating !== null}
                >
                  <GoogleSlidesIcon className="h-5 w-5" />
                  <span className="font-medium">
                    {isQuickCreating === 'slide' ? 'Creating...' : 'New Google Slides'}
                  </span>
                </Button>
              </div>

              {driveError && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{driveError}</span>
                  </div>
                  {needsReauth ? (
                    <GoogleSignInButton
                      onClick={handleConnect}
                      isLoading={isConnecting}
                      label="Reconnect Google"
                      className="py-1 px-2.5 text-xs"
                    />
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={loadRecentDriveFiles}
                    >
                      Retry
                    </Button>
                  )}
                </div>
              )}

              <div className="rounded-xl border border-slate-200/85 dark:border-slate-800 overflow-hidden">
                <div className="bg-slate-50/90 dark:bg-slate-900/80 px-3.5 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
                  Recent Google Drive Files
                </div>
                {isLoadingDrive ? (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {Array.from({ length: 4 }).map((_, idx) => (
                      <div key={idx} className="flex items-center gap-3 px-3.5 py-2.5 animate-pulse">
                        <div className="h-4 w-4 rounded bg-slate-200 dark:bg-slate-800" />
                        <div className="h-3.5 flex-1 rounded bg-slate-200 dark:bg-slate-800" />
                        <div className="h-3 w-16 rounded bg-slate-200 dark:bg-slate-800" />
                      </div>
                    ))}
                  </div>
                ) : recentDriveFiles.length === 0 ? (
                  <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                    No recent Google Drive files found yet. Create a Google Doc, Sheet, or Slides deck above to get started.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {recentDriveFiles.map((file) => (
                      <button
                        key={file.id}
                        type="button"
                        onClick={() => window.open(file.webViewLink, '_blank', 'noopener,noreferrer')}
                        className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <DriveTypeIcon mimeType={file.mimeType} url={file.webViewLink} className="h-4 w-4 shrink-0" />
                          <div className="min-w-0">
                            <span className="block truncate font-medium text-slate-900 dark:text-slate-100">
                              {file.name}
                            </span>
                            <span className="block text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {getDriveFileTypeLabel(file.mimeType, file.webViewLink)}
                              {file.modifiedTime ? ` · Updated ${new Date(file.modifiedTime).toLocaleDateString()}` : ''}
                            </span>
                          </div>
                        </div>
                        <ExternalLink className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
