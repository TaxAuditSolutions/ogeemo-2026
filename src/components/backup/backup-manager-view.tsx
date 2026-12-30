'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Link from 'next/link';
import {
    LoaderCircle,
    CheckCircle,
    XCircle,
    Clock,
    ExternalLink,
    ShieldCheck,
    RotateCcw,
    FileDown,
    Download,
    ChevronDown,
    ChevronRight,
    ChevronLeft,
} from 'lucide-react';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { useToast } from '@/hooks/use-toast';
import {
    startFirestoreBackup,
    startAuthBackup,
    getBackupStatus,
    listBackups,
    restoreFirestoreBackup,
    getDownloadUrl,
    type ListBackupsResult,
} from '@/services/backup-service';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import firebaseConfig from '@/lib/config';
import {
    BACKUP_SCOPE_OPTIONS,
    type BackupScopeLabel,
    backupBucketName,
    formatBackupDate,
    formatBackupError,
    formatBackupScopeLabel,
    formatBytes,
    shortObjectPath,
    describeBackupObject,
    storageConsoleUrl,
} from '@/lib/backup-utils';

type TaskStatus = 'idle' | 'running' | 'success' | 'error' | 'pending';
interface TaskState {
    status: TaskStatus;
    message: string;
    /** gs:// URI of the output, rendered as a link when present. */
    uri?: string;
}

const POLL_INTERVAL_MS = 3000;
/** ~2 minutes of polling for large database jobs before giving up politely. */
const MAX_POLLS = 40;
const RESTORE_CONFIRM_WORD = 'RESTORE';

/**
 * Backup & Portability: three clearly separated actions - Back up, Restore and
 * Export - all backed by server-side Cloud Functions writing to the project's
 * backups bucket (gs://<project>-backups/).
 */
export function BackupManagerView() {
    // Backup list (shared by the Backup and Restore cards).
    const [backups, setBackups] = useState<ListBackupsResult | null>(null);
    const [listError, setListError] = useState<string | null>(null);
    const [isLoadingList, setIsLoadingList] = useState(true);

    // Backup card.
    const [selectedScope, setSelectedScope] = useState<BackupScopeLabel>('full-database');
    const [backupTask, setBackupTask] = useState<TaskState>({ status: 'idle', message: '' });
    const [isBackingUp, setIsBackingUp] = useState(false);
    const [expandedBackup, setExpandedBackup] = useState<string | null>(null);
    const [downloadingPath, setDownloadingPath] = useState<string | null>(null);

    // Restore card.
    const [restoreTarget, setRestoreTarget] = useState('');
    const [restoreConfirmText, setRestoreConfirmText] = useState('');
    const [restoreTask, setRestoreTask] = useState<TaskState>({ status: 'idle', message: '' });
    const [isRestoring, setIsRestoring] = useState(false);

    // Export card.
    const [isExportingDirectory, setIsExportingDirectory] = useState(false);

    const { toast } = useToast();
    const bucketName = backupBucketName(firebaseConfig.projectId);
    const databaseBackups = backups?.databaseBackups ?? [];
    const selectedScopeConfig =
        BACKUP_SCOPE_OPTIONS.find((option) => option.value === selectedScope) ?? BACKUP_SCOPE_OPTIONS[0];
    const groupedDatabaseBackups = React.useMemo(() => {
        const groups = new Map<string, typeof databaseBackups>();
        for (const backup of databaseBackups) {
            const scopeKey = backup.scopeLabel || 'full-database';
            const list = groups.get(scopeKey) ?? [];
            list.push(backup);
            groups.set(scopeKey, list);
        }
        return Array.from(groups.entries()).map(([scopeLabel, items]) => ({
            scopeLabel,
            title: formatBackupScopeLabel(scopeLabel),
            items,
        }));
    }, [databaseBackups]);

    const refreshBackups = useCallback(async () => {
        try {
            const result = await listBackups();
            setBackups(result);
            setListError(null);
        } catch (error) {
            setListError(formatBackupError(error));
        } finally {
            setIsLoadingList(false);
        }
    }, []);

    useEffect(() => {
        refreshBackups();
    }, [refreshBackups]);

    /** Polls a running database job (backup or restore) until it settles. */
    const pollOperation = async (operationName: string, runningMessage: string, doneMessage: string): Promise<TaskState> => {
        for (let attempt = 0; attempt < MAX_POLLS; attempt += 1) {
            await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
            try {
                const status = await getBackupStatus(operationName);
                if (status.status === 'completed') {
                    return { status: 'success', message: doneMessage, uri: status.outputUriPrefix ?? undefined };
                }
                if (status.status === 'failed') {
                    return { status: 'error', message: status.message || 'The operation failed.' };
                }
            } catch {
                // Transient polling error - keep trying until the attempt budget runs out.
            }
        }
        return { status: 'pending', message: `${runningMessage} is still processing in the cloud - refresh this page in a few minutes.` };
    };

    const handleBackUpNow = async () => {
        setIsBackingUp(true);
        setBackupTask({
            status: 'running',
            message: `Starting ${selectedScopeConfig.title.toLowerCase()} backup...`,
        });
        try {
            const result = await startFirestoreBackup(selectedScope);
            if (result.status === 'completed') {
                setBackupTask({
                    status: 'success',
                    message: 'Backup completed. Your files are in the backups bucket.',
                    uri: result.outputUriPrefix,
                });
                toast({ title: 'Backup completed', description: 'Your database backup is ready.' });
            } else {
                const task = await pollOperation(
                    result.operationName,
                    'The backup',
                    'Backup completed. Your files are in the backups bucket.'
                );
                setBackupTask({ ...task, uri: task.uri ?? result.outputUriPrefix });
                if (task.status === 'success') {
                    toast({ title: 'Backup completed', description: task.message });
                } else if (task.status === 'error') {
                    toast({ variant: 'destructive', title: 'Backup failed', description: task.message });
                } else {
                    toast({ title: 'Backup is processing', description: task.message });
                }
            }
        } catch (error) {
            const message = formatBackupError(error);
            setBackupTask({ status: 'error', message });
            toast({ variant: 'destructive', title: 'Backup could not start', description: message });
        } finally {
            setIsBackingUp(false);
            refreshBackups();
        }
    };

    const handleRestore = async () => {
        if (!restoreTarget || restoreConfirmText !== RESTORE_CONFIRM_WORD) return;
        setIsRestoring(true);
        setRestoreTask({ status: 'running', message: 'Restoring from the selected backup...' });
        try {
            const result = await restoreFirestoreBackup(restoreTarget);
            if (result.status === 'completed') {
                setRestoreTask({ status: 'success', message: result.message });
                toast({ title: 'Restore completed', description: result.message });
            } else {
                const task = await pollOperation(
                    result.operationName,
                    'The restore',
                    'Restore completed. Your database now contains the data from that backup.'
                );
                setRestoreTask(task);
                if (task.status === 'success') {
                    toast({ title: 'Restore completed', description: task.message });
                } else if (task.status === 'error') {
                    toast({ variant: 'destructive', title: 'Restore failed', description: task.message });
                } else {
                    toast({ title: 'Restore is processing', description: task.message });
                }
            }
        } catch (error) {
            const message = formatBackupError(error);
            setRestoreTask({ status: 'error', message });
            toast({ variant: 'destructive', title: 'Restore could not start', description: message });
        } finally {
            setIsRestoring(false);
            setRestoreConfirmText('');
        }
    };

    /** Fetches a short-lived signed URL and triggers a browser download. */
    const downloadObject = async (objectPath: string) => {
        const { url } = await getDownloadUrl(objectPath);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.rel = 'noopener noreferrer';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
    };

    const handleDownloadFile = async (objectPath: string) => {
        setDownloadingPath(objectPath);
        try {
            await downloadObject(objectPath);
        } catch (error) {
            toast({ variant: 'destructive', title: 'Download failed', description: formatBackupError(error) });
        } finally {
            setDownloadingPath(null);
        }
    };

    const handleExportDirectory = async () => {
        setIsExportingDirectory(true);
        try {
            const result = await startAuthBackup();
            const objectPath = result.destination.replace(`gs://${bucketName}/`, '');
            await downloadObject(objectPath);
            toast({ title: 'Member directory ready', description: result.message });
            refreshBackups();
        } catch (error) {
            toast({ variant: 'destructive', title: 'Export failed', description: formatBackupError(error) });
        } finally {
            setIsExportingDirectory(false);
        }
    };

    const StatusIndicator = ({ task }: { task: TaskState }) => {
        switch (task.status) {
            case 'running':
                return <LoaderCircle className="h-4 w-4 text-blue-500 animate-spin" />;
            case 'success':
                return <CheckCircle className="h-4 w-4 text-green-500" />;
            case 'pending':
                return <Clock className="h-4 w-4 text-amber-500" />;
            case 'error':
                return <XCircle className="h-4 w-4 text-destructive" />;
            default:
                return null;
        }
    };

    /** Inline status block: icon + message, with a bucket link when output exists. */
    const TaskBlock = ({ task }: { task: TaskState }) => (
        <div className="p-3 rounded-lg bg-muted space-y-1">
            <div className="flex items-center gap-2 text-sm font-medium">
                <StatusIndicator task={task} />
                <span>{task.message}</span>
            </div>
            {task.uri && (
                <a
                    href={storageConsoleUrl(bucketName, task.uri)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-primary underline-offset-2 hover:underline break-all"
                >
                    <ExternalLink className="h-3 w-3 shrink-0" /> {task.uri}
                </a>
            )}
        </div>
    );

    return (
        <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
            <div className="print:hidden">
                <Link
                    href="/settings"
                    className="inline-flex items-center gap-1 text-sm font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
                >
                    <ChevronLeft className="h-4 w-4" />
                    Back to Settings
                </Link>
            </div>

            <header className="print:hidden flex items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                    <OgeemoIcon name="backups" className="h-10 w-10" framed={false} />
                </div>
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                        Backup &amp; Portability
                    </h1>
                    <p className="mt-1 text-sm sm:text-base text-slate-500 dark:text-slate-400">
                        Back up your database, restore a point-in-time snapshot, or export your data in portable formats.
                    </p>
                </div>
            </header>

            <div className="space-y-6">
                <Alert className="rounded-2xl border-emerald-200/80 dark:border-emerald-900/60 bg-[#eef5f2]/70 dark:bg-emerald-950/30">
                    <ShieldCheck className="h-4 w-4 text-[#0c6b53] dark:text-emerald-400" />
                    <AlertTitle className="text-[#23433a] dark:text-emerald-200">Data Portability Mandate</AlertTitle>
                    <AlertDescription className="text-xs space-y-1.5 text-slate-600 dark:text-slate-300">
                        <p>Ogeemo operates on an <strong>&ldquo;Ethical Exit&rdquo;</strong> policy. You own your data — exports are free, server-side, and stored in your secure backups bucket.</p>
                        <p className="font-semibold text-[#0c6b53] dark:text-emerald-400">Your data remains accessible and free to export even if your subscription is terminated.</p>
                    </AlertDescription>
                </Alert>

                {/* 1. BACK UP */}
                <Card className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                    <CardHeader className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-4">
                        <CardTitle className="flex items-center gap-2 text-base font-semibold text-[#23433a] dark:text-emerald-200">
                            <OgeemoIcon name="backups" className="h-5 w-5" framed={false} /> Backup
                        </CardTitle>
                        <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
                            Create a point-in-time copy of your business database in Ogeemo&apos;s secure backups bucket
                            (<code className="text-[11px]">gs://{bucketName}/firestore-exports/{selectedScope}/</code>).
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4 p-6">
                        <div className="space-y-2">
                            <Label htmlFor="backup-scope" className="text-slate-700 dark:text-slate-300">Backup scope</Label>
                            <select
                                id="backup-scope"
                                className="h-10 w-full rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0c6b53]"
                                value={selectedScope}
                                onChange={(event) => setSelectedScope(event.target.value as BackupScopeLabel)}
                                disabled={isBackingUp}
                            >
                                {BACKUP_SCOPE_OPTIONS.map((option) => (
                                    <option key={option.value} value={option.value}>
                                        {option.title} (firestore-exports/{option.value}/)
                                    </option>
                                ))}
                            </select>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {selectedScopeConfig.description}
                                {selectedScopeConfig.collectionIds
                                    ? ` Collections: ${selectedScopeConfig.collectionIds.join(', ')}.`
                                    : ''}
                            </p>
                        </div>
                        <Button
                            onClick={handleBackUpNow}
                            disabled={isBackingUp}
                            className="h-11 w-full rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white font-medium shadow-xs"
                        >
                            {isBackingUp ? (
                                <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                            ) : (
                                <OgeemoIcon name="backups" className="mr-2 h-4 w-4" framed={false} />
                            )}
                            {isBackingUp ? 'Backing up...' : `Back up ${selectedScopeConfig.title.toLowerCase()} now`}
                        </Button>
                        {backupTask.status !== 'idle' && <TaskBlock task={backupTask} />}

                        <div className="border-t border-slate-100 dark:border-slate-800/80 pt-4">
                            <div className="flex items-center justify-between">
                                <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200">Recent backups</h4>
                                <Button variant="ghost" size="sm" className="h-8 rounded-lg text-xs" onClick={refreshBackups} disabled={isLoadingList}>
                                    Refresh
                                </Button>
                            </div>
                            {isLoadingList && <p className="py-2 text-sm text-slate-500 dark:text-slate-400">Loading backups...</p>}
                            {!isLoadingList && listError && (
                                <p className="py-2 text-sm text-destructive">{listError}</p>
                            )}
                            {!isLoadingList && !listError && databaseBackups.length === 0 && (
                                <p className="py-2 text-sm text-slate-500 dark:text-slate-400">
                                    No backups yet. Press <strong>Back up now</strong> to create your first one.
                                </p>
                            )}
                            {!isLoadingList && !listError && groupedDatabaseBackups.length > 0 && (
                                <div className="space-y-4 pt-3">
                                    {groupedDatabaseBackups.map((group) => (
                                        <div key={group.scopeLabel} className="space-y-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 p-3.5">
                                            <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-slate-800 pb-2">
                                                <div>
                                                    <p className="text-xs font-semibold text-[#0c6b53] dark:text-emerald-400">
                                                        {group.title}
                                                    </p>
                                                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                                        firestore-exports/{group.scopeLabel}/
                                                    </p>
                                                </div>
                                                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                                    {group.items.length} backup{group.items.length === 1 ? '' : 's'}
                                                </span>
                                            </div>
                                            <ul className="divide-y divide-slate-200/70 dark:divide-slate-800">
                                                {group.items.map((backup) => {
                                                    const isExpanded = expandedBackup === backup.prefix;
                                                    return (
                                                        <li key={backup.prefix} className="space-y-2 py-2.5">
                                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                                <div className="min-w-0">
                                                                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 tabular-nums">{formatBackupDate(backup.updatedAt)}</p>
                                                                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                                                        {backup.fileCount} file{backup.fileCount === 1 ? '' : 's'} &middot; {formatBytes(backup.totalSize)}
                                                                    </p>
                                                                </div>
                                                                <div className="flex shrink-0 gap-2">
                                                                    <Button
                                                                        size="sm"
                                                                        variant="outline"
                                                                        className="h-8 rounded-lg border-slate-200/90 dark:border-slate-700 text-xs"
                                                                        onClick={() => setExpandedBackup(isExpanded ? null : backup.prefix)}
                                                                    >
                                                                        {isExpanded ? <ChevronDown className="mr-1 h-3.5 w-3.5" /> : <ChevronRight className="mr-1 h-3.5 w-3.5" />}
                                                                        Files
                                                                    </Button>
                                                                    <Button
                                                                        size="sm"
                                                                        variant="outline"
                                                                        className="h-8 rounded-lg border-slate-200/90 dark:border-slate-700 text-xs"
                                                                        onClick={() => {
                                                                            setRestoreTarget(backup.prefix);
                                                                            setRestoreConfirmText('');
                                                                            setRestoreTask({ status: 'idle', message: '' });
                                                                            document.getElementById('restore-target')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                                                        }}
                                                                    >
                                                                        <RotateCcw className="mr-1 h-3.5 w-3.5" /> Restore this
                                                                    </Button>
                                                                </div>
                                                            </div>
                                                            {isExpanded && (
                                                                <ul className="max-h-56 space-y-1 overflow-y-auto border-l-2 border-slate-200 dark:border-slate-700 pl-3">
                                                                    {backup.files.map((file) => {
                                                                        const relativePath = shortObjectPath(backup.prefix, file.path);
                                                                        const description = describeBackupObject(relativePath);

                                                                        return (
                                                                            <li key={file.path} className="flex items-center justify-between gap-2 text-xs">
                                                                                <span className="min-w-0 flex-1" title={file.path}>
                                                                                    <span className="block truncate font-medium text-slate-800 dark:text-slate-200">{description.label}</span>
                                                                                    {description.description && (
                                                                                        <span className="block truncate text-slate-500 dark:text-slate-400">
                                                                                            {description.description}
                                                                                        </span>
                                                                                    )}
                                                                                </span>
                                                                                <span className="flex shrink-0 items-center gap-2 text-slate-500 dark:text-slate-400 tabular-nums">
                                                                                    {formatBytes(file.size)}
                                                                                    <button
                                                                                        type="button"
                                                                                        aria-label={`Download ${description.label} (${relativePath})`}
                                                                                        className="rounded p-1 text-[#0c6b53] dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 disabled:opacity-50"
                                                                                        disabled={downloadingPath === file.path}
                                                                                        onClick={() => handleDownloadFile(file.path)}
                                                                                    >
                                                                                        {downloadingPath === file.path ? (
                                                                                            <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                                                                                        ) : (
                                                                                            <Download className="h-3.5 w-3.5" />
                                                                                        )}
                                                                                    </button>
                                                                                </span>
                                                                            </li>
                                                                        );
                                                                    })}
                                                                </ul>
                                                            )}
                                                        </li>
                                                    );
                                                })}
                                            </ul>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </CardContent>
                </Card>

                {/* 2. RESTORE */}
                <Card className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                    <CardHeader className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-4">
                        <CardTitle className="flex items-center gap-2 text-base font-semibold text-[#23433a] dark:text-emerald-200">
                            <RotateCcw className="h-4 w-4 text-destructive" /> Restore
                        </CardTitle>
                        <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
                            Recover your business database from one of the backups listed above.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4 p-6">
                        <Alert className="rounded-xl border-destructive/40 bg-destructive/5">
                            <XCircle className="h-4 w-4 text-destructive" />
                            <AlertTitle>Restoring overwrites matching records</AlertTitle>
                            <AlertDescription className="text-xs">
                                Records that exist in the backup replace the current versions with the same IDs.
                                Records created after the backup are <strong>not</strong> deleted. Take a fresh backup first if you are unsure.
                            </AlertDescription>
                        </Alert>
                        <div className="space-y-2">
                            <Label htmlFor="restore-target" className="text-slate-700 dark:text-slate-300">Backup to restore</Label>
                            <select
                                id="restore-target"
                                className="h-10 w-full rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0c6b53]"
                                value={restoreTarget}
                                onChange={(event) => setRestoreTarget(event.target.value)}
                                disabled={isRestoring || databaseBackups.length === 0}
                            >
                                <option value="">
                                    {databaseBackups.length === 0 ? 'No backups available' : 'Choose a backup...'}
                                </option>
                                {groupedDatabaseBackups.map((group) => (
                                    <optgroup key={group.scopeLabel} label={group.title}>
                                        {group.items.map((backup) => (
                                            <option key={backup.prefix} value={backup.prefix}>
                                                {group.title} — {formatBackupDate(backup.updatedAt)} - {backup.fileCount} files ({formatBytes(backup.totalSize)})
                                            </option>
                                        ))}
                                    </optgroup>
                                ))}
                            </select>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="restore-confirm" className="text-slate-700 dark:text-slate-300">Type {RESTORE_CONFIRM_WORD} to confirm</Label>
                            <Input
                                id="restore-confirm"
                                value={restoreConfirmText}
                                onChange={(event) => setRestoreConfirmText(event.target.value)}
                                placeholder={RESTORE_CONFIRM_WORD}
                                autoComplete="off"
                                disabled={isRestoring}
                                className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700"
                            />
                        </div>
                        <Button
                            variant="destructive"
                            className="h-10 w-full rounded-xl font-medium"
                            disabled={isRestoring || !restoreTarget || restoreConfirmText !== RESTORE_CONFIRM_WORD}
                            onClick={handleRestore}
                        >
                            {isRestoring ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-2 h-4 w-4" />}
                            {isRestoring ? 'Restoring...' : 'Restore backup'}
                        </Button>
                        {restoreTask.status !== 'idle' && <TaskBlock task={restoreTask} />}
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Restores bring back business records only. Member accounts and passwords are never included in
                            exports — members sign in as usual after a restore.
                        </p>
                    </CardContent>
                </Card>

                {/* 3. EXPORT */}
                <Card className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                    <CardHeader className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-4">
                        <CardTitle className="flex items-center gap-2 text-base font-semibold text-[#23433a] dark:text-emerald-200">
                            <FileDown className="h-4 w-4 text-[#0c6b53] dark:text-emerald-400" /> Export
                        </CardTitle>
                        <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
                            Take your data with you in portable formats — no cloud console or special tools needed.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 p-6">
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 p-4">
                            <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Member directory (CSV)</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Emails, names, roles and workspace — opens in Excel, Google Sheets, HR and CRM tools.
                                </p>
                            </div>
                            <Button
                                size="sm"
                                onClick={handleExportDirectory}
                                disabled={isExportingDirectory}
                                className="h-9 shrink-0 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 font-medium"
                            >
                                {isExportingDirectory ? (
                                    <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                                ) : (
                                    <Download className="mr-2 h-4 w-4" />
                                )}
                                {isExportingDirectory ? 'Preparing...' : 'Download'}
                            </Button>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 p-4">
                            <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Database backup files</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Firestore&apos;s native export format — downloadable file by file from the Backup list above.
                                </p>
                            </div>
                            <Button size="sm" variant="outline" asChild className="h-9 shrink-0 rounded-xl border-slate-200/90 dark:border-slate-700 px-3.5">
                                <a href={storageConsoleUrl(bucketName)} target="_blank" rel="noopener noreferrer">
                                    Open bucket <ExternalLink className="ml-2 h-3.5 w-3.5" />
                                </a>
                            </Button>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Database exports can be imported back into any Firestore project; the member directory CSV is
                            ready for spreadsheets and third-party tools.
                        </p>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}






