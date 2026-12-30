'use client';

import * as React from 'react';
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { LoaderCircle, ChevronLeft, Trash2, Undo } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import {
  getTrashedActionChips,
  restoreActionChips,
  deleteActionChips,
  type ActionChipData,
} from '@/services/project-service';
import { ActionChip } from './ActionChip';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";


export function TrashView() {
  const [trashedChips, setTrashedChips] = React.useState<ActionChipData[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const { user } = useAuth();
  const { toast } = useToast();
  const [isDeleteAllAlertOpen, setIsDeleteAllAlertOpen] = React.useState(false);


  const loadTrashedChips = React.useCallback(async () => {
    if (user) {
      setIsLoading(true);
      try {
        const chips = await getTrashedActionChips(user.uid);
        setTrashedChips(chips);
      } catch (error) {
        console.error("Failed to load trashed chips:", error);
        toast({
          variant: 'destructive',
          title: 'Failed to load trash',
          description: error instanceof Error ? error.message : 'An unknown error occurred.',
        });
      } finally {
        setIsLoading(false);
      }
    } else {
      setIsLoading(false);
    }
  }, [user, toast]);

  React.useEffect(() => {
    loadTrashedChips();
  }, [loadTrashedChips]);
  
  const handleRestoreAll = async () => {
    if (!user || trashedChips.length === 0) return;
    try {
        await restoreActionChips(user.uid, trashedChips);
        toast({ title: "All Action Chips Restored", description: "All items have been moved back to 'Available Action Chips'."});
        setTrashedChips([]);
        // Notify other components that chips have been updated
        window.dispatchEvent(new Event('chipsUpdated'));
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Restore Failed', description: error.message });
    }
  };
  
  const handleDeleteContents = async () => {
    if (!user || trashedChips.length === 0) return;
    try {
        // The service function now handles deleting all items when passed the full array.
        await deleteActionChips(user.uid, trashedChips.map(c => c.id));
        toast({ title: "Trash Emptied", description: "All trashed items have been permanently deleted."});
        setTrashedChips([]);
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Delete Failed', description: error.message });
    } finally {
        setIsDeleteAllAlertOpen(false);
    }
  };


  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] w-full items-center justify-center">
        <LoaderCircle className="h-9 w-9 animate-spin text-[#0c6b53] dark:text-emerald-400" />
      </div>
    );
  }

  return (
    <>
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
        <div>
            <Link
                href="/action-manager/manage"
                className="inline-flex items-center gap-1 text-sm font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
            >
                <ChevronLeft className="h-4 w-4" />
                Back to Action Chip Library
            </Link>
        </div>

        <header className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                <Trash2 className="h-7 w-7 text-[#0c6b53] dark:text-emerald-400" />
            </div>
            <div>
                <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                    Action Chip Trash
                </h1>
                <p className="mt-1 text-sm sm:text-base text-slate-500 dark:text-slate-400">
                    Restore or permanently delete custom Action Chips moved to Trash.
                </p>
            </div>
        </header>

        <Card className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <CardHeader className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-4">
                <CardTitle className="text-base font-semibold text-[#23433a] dark:text-emerald-200">
                    Trashed Action Chips
                </CardTitle>
                <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
                    Items removed from your library remain here until restored or emptied.
                </CardDescription>
            </CardHeader>
            <CardContent className="min-h-[200px] p-6">
                {trashedChips.length > 0 ? (
                    <div className="flex flex-wrap gap-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4">
                        {trashedChips.map((chip, index) => (
                           <ActionChip
                                key={`${chip.id}-${index}`}
                                chip={chip}
                                index={index}
                                // No individual delete from the chip itself
                            />
                        ))}
                    </div>
                ) : (
                    <div className="flex min-h-[160px] flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
                        <Trash2 className="h-8 w-8 opacity-25" />
                        <p className="text-sm">Trash is empty.</p>
                    </div>
                )}
            </CardContent>
            <CardFooter className="justify-end gap-2 border-t border-slate-100 dark:border-slate-800/80 px-6 py-4">
                 <Button
                    variant="outline"
                    onClick={handleRestoreAll}
                    disabled={trashedChips.length === 0}
                    className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700"
                 >
                    <Undo className="mr-2 h-4 w-4" /> Restore all
                </Button>
                <Button
                    variant="destructive"
                    onClick={() => setIsDeleteAllAlertOpen(true)}
                    disabled={trashedChips.length === 0}
                    className="h-10 rounded-xl"
                >
                    <Trash2 className="mr-2 h-4 w-4" /> Empty trash
                </Button>
            </CardFooter>
        </Card>
    </div>
     <AlertDialog open={isDeleteAllAlertOpen} onOpenChange={setIsDeleteAllAlertOpen}>
        <AlertDialogContent className="rounded-2xl">
            <AlertDialogHeader>
                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                <AlertDialogDescription>
                    This will permanently delete all {trashedChips.length} items in the trash. This action cannot be undone.
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleDeleteContents} className="rounded-xl bg-destructive hover:bg-destructive/90">
                    Empty trash
                </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
