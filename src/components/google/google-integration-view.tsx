'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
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
  FileText,
  Sheet,
  Presentation,
  FolderOpen,
  HardDrive,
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
  createDriveWorkspaceItem,
  getDriveFileTypeLabel,
  GoogleWorkspaceAuthError,
  listDriveItems,
  type GoogleDriveItem,
  type WorkspaceCreateKind,
} from '@/lib/google-drive-api';

export function GoogleIntegrationView() {
  const [apps, setApps] = useState<GoogleApp[]>(allApps);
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
            .map((name: string) => (allApps as GoogleApp[]).find((app: GoogleApp) => app.name === name))
            .filter((app: GoogleApp | undefined): app is GoogleApp => Boolean(app));
          const remainingApps = (allApps as GoogleApp[]).filter((app: GoogleApp) => !savedOrder.includes(app.name));
          setApps([...orderedApps, ...remainingApps]);
        } else {
          setApps(allApps);
        }
      }
    }
    loadOrder();
  }, [user]);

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
      [...prev].sort((a, b) => {
        return direction === 'asc' ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name);
      })
    );
  };

  const handleSaveOrder = async () => {
    if (!user) return;
    try {
      const orderToSave = apps.map((app) => app.name);
      const profile = await getUserProfile(user.uid);
      await updateUserProfile(user.uid, user.email || '', {
        ...profile,
        preferences: { ...profile?.preferences, googleAppsOrder: orderToSave },
      });
      toast({ title: 'App Order Saved' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: error.message });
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
    <div className="p-4 sm:p-6 flex flex-col items-center h-full">
      <div className="w-full max-w-3xl space-y-6">
        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="relative pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pr-8">
              <div className="flex items-center gap-3">
                <div className="rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm dark:border-slate-800">
                  <OgeemoIcon name="google-apps" className="h-9 w-9" framed={false} />
                </div>
                <div>
                  <CardTitle>Google Workspace Hub</CardTitle>
                  <CardDescription>
                    Connect Google Drive to create Docs, Sheets, and Slides or open recent files directly
                  </CardDescription>
                </div>
              </div>
              <Button asChild variant="outline" size="sm" className="w-fit">
                <Link href="/document-manager">
                  <FolderOpen className="mr-2 h-4 w-4" />
                  Open Document Manager
                </Link>
              </Button>
            </div>
            <div className="absolute top-4 right-4">
              <Button asChild variant="ghost" size="icon">
                <Link href="/co-pilot">
                  <X className="h-5 w-5" />
                  <span className="sr-only">Back to Ogeemo Co-Pilot</span>
                </Link>
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {!accessToken ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-6 text-center dark:border-slate-800 dark:bg-slate-900/50 space-y-3">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                  <HardDrive className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-foreground">Connect Your Google Workspace</h3>
                  <p className="text-sm text-muted-foreground max-w-md mx-auto">
                    Sign in with Google to view your recent Google Drive files and create live Google Docs, Google Sheets, and Google Slides straight from Ogeemo.
                  </p>
                </div>
                {driveError && (
                  <div className="mx-auto max-w-md flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-left text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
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
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span className="font-semibold">Google Workspace Connected</span>
                    {user?.email && <span className="opacity-80">({user.email})</span>}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={loadRecentDriveFiles}
                      disabled={isLoadingDrive}
                    >
                      <RefreshCw className={`mr-1 h-3.5 w-3.5 ${isLoadingDrive ? 'animate-spin' : ''}`} />
                      Refresh
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => {
                        clearGoogleAccessToken();
                        toast({ title: 'Disconnected from Google Workspace' });
                      }}
                    >
                      <LogOut className="mr-1 h-3.5 w-3.5" />
                      Disconnect
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="justify-start border-slate-200 dark:border-slate-800"
                    onClick={() => handleQuickCreate('doc')}
                    disabled={isQuickCreating !== null}
                  >
                    <FileText className="mr-2 h-4 w-4 text-blue-600" />
                    {isQuickCreating === 'doc' ? 'Creating...' : 'New Google Doc'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="justify-start border-slate-200 dark:border-slate-800"
                    onClick={() => handleQuickCreate('sheet')}
                    disabled={isQuickCreating !== null}
                  >
                    <Sheet className="mr-2 h-4 w-4 text-emerald-600" />
                    {isQuickCreating === 'sheet' ? 'Creating...' : 'New Google Sheet'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="justify-start border-slate-200 dark:border-slate-800"
                    onClick={() => handleQuickCreate('slide')}
                    disabled={isQuickCreating !== null}
                  >
                    <Presentation className="mr-2 h-4 w-4 text-amber-600" />
                    {isQuickCreating === 'slide' ? 'Creating...' : 'New Google Slides'}
                  </Button>
                </div>

                {driveError && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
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
                      <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={loadRecentDriveFiles}>
                        Retry
                      </Button>
                    )}
                  </div>
                )}

                <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="bg-slate-50 px-3 py-2 text-xs font-semibold text-muted-foreground border-b border-slate-200 dark:bg-slate-900/60 dark:border-slate-800">
                    Recent Google Drive Files
                  </div>
                  {isLoadingDrive ? (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {Array.from({ length: 4 }).map((_, idx) => (
                        <div key={idx} className="flex items-center gap-3 px-3 py-2.5 animate-pulse">
                          <div className="h-4 w-4 rounded bg-slate-200 dark:bg-slate-800" />
                          <div className="h-3.5 flex-1 rounded bg-slate-200 dark:bg-slate-800" />
                          <div className="h-3 w-16 rounded bg-slate-200 dark:bg-slate-800" />
                        </div>
                      ))}
                    </div>
                  ) : recentDriveFiles.length === 0 ? (
                    <div className="p-6 text-center text-sm text-muted-foreground">
                      No recent Google Drive files found yet. Create a Google Doc, Sheet, or Slides deck above to get started.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {recentDriveFiles.map((file) => (
                        <button
                          key={file.id}
                          type="button"
                          onClick={() => window.open(file.webViewLink, '_blank', 'noopener,noreferrer')}
                          className="w-full flex items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-900/60 transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <DriveTypeIcon mimeType={file.mimeType} url={file.webViewLink} className="h-4 w-4 shrink-0" />
                            <div className="min-w-0">
                              <span className="block truncate font-medium text-foreground">{file.name}</span>
                              <span className="block text-[11px] text-muted-foreground">
                                {getDriveFileTypeLabel(file.mimeType, file.webViewLink)}
                                {file.modifiedTime ? ` · Updated ${new Date(file.modifiedTime).toLocaleDateString()}` : ''}
                              </span>
                            </div>
                          </div>
                          <ExternalLink className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200 dark:border-slate-800">
          <CardHeader className="text-center pb-3">
            <CardTitle className="text-xl">Quick Workspace Shortcuts</CardTitle>
            <CardDescription>
              Drag and drop your favorite Google Workspace apps into your preferred order
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-center">
              <div className="flex justify-center gap-2 mb-4">
                <Button variant="outline" size="sm" onClick={() => handleSort('asc')}>
                  <ArrowDownAZ className="mr-2 h-4 w-4" /> A-Z
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleSort('desc')}>
                  <ArrowUpZA className="mr-2 h-4 w-4" /> Z-A
                </Button>
                <Button variant="outline" size="sm" onClick={handleSaveOrder}>
                  <Save className="mr-2 h-4 w-4" /> Save Order
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-4">
                {apps.map((app, index) => (
                  <DraggableAppButton key={app.name} app={app} index={index} moveApp={moveApp} />
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
