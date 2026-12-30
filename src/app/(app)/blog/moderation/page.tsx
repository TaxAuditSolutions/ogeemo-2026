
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
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { LoaderCircle, ThumbsUp, ThumbsDown, FileText, ChevronLeft, ShieldCheck, User, MessageSquare } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/context/auth-context';
import { getPendingComments, updateCommentStatus, deleteComment, type BlogCommentWithPost } from '@/services/blog-service';
import { format } from 'date-fns';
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


export default function CommentModerationPage() {
  const [pendingComments, setPendingComments] = useState<BlogCommentWithPost[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [commentToAction, setCommentToAction] = useState<{ action: 'approve' | 'reject'; comment: BlogCommentWithPost } | null>(null);

  const { user } = useAuth();
  const { toast } = useToast();

  const loadPendingComments = useCallback(async () => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const comments = await getPendingComments(user.uid);
      setPendingComments(comments);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to load comments', description: error.message });
    } finally {
      setIsLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    loadPendingComments();
  }, [loadPendingComments]);

  const handleActionConfirm = async () => {
    if (!commentToAction) return;

    const { action, comment } = commentToAction;

    try {
      if (action === 'approve') {
        await updateCommentStatus(comment.postId, comment.id, 'approved');
        toast({ title: 'Comment Approved' });
      } else { // reject
        await deleteComment(comment.postId, comment.id);
        toast({ title: 'Comment Rejected' });
      }
      setPendingComments(prev => prev.filter(c => c.id !== comment.id));
    } catch (error: any) {
      toast({ variant: 'destructive', title: `Failed to ${action} comment`, description: error.message });
    } finally {
      setCommentToAction(null);
    }
  };

  return (
    <>
      <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
        <div>
          <Link
            href="/marketing-manager"
            className="inline-flex items-center gap-1 text-sm font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
          >
            <ChevronLeft className="h-4 w-4" />
            Back to Marketing Manager
          </Link>
        </div>

        <header className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <ShieldCheck className="h-7 w-7 text-[#0c6b53] dark:text-emerald-400" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
              Comment Moderation
            </h1>
            <p className="mt-1 text-sm sm:text-base text-slate-500 dark:text-slate-400">
              Approve or reject comments submitted on your blog posts.
            </p>
          </div>
        </header>

        <Card className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <CardHeader className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-4">
            <CardTitle className="text-base font-semibold text-[#23433a] dark:text-emerald-200">
              Pending Comments
            </CardTitle>
            <CardDescription className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              {pendingComments.length} comment{pendingComments.length === 1 ? '' : 's'} awaiting your review.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6">
            {isLoading ? (
              <div className="flex h-48 items-center justify-center">
                <LoaderCircle className="h-8 w-8 animate-spin text-[#0c6b53] dark:text-emerald-400" />
              </div>
            ) : pendingComments.length > 0 ? (
              <div className="space-y-3">
                {pendingComments.map(comment => (
                  <div
                    key={comment.id}
                    className="rounded-xl border border-slate-200/85 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 p-4 transition-colors hover:bg-emerald-50/30 dark:hover:bg-emerald-950/20"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                          <User className="h-4 w-4 text-slate-400" />
                          <span className="font-semibold text-slate-900 dark:text-slate-100">{comment.authorName}</span>
                          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            on {format(new Date(comment.createdAt), 'PP')}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <FileText className="h-3.5 w-3.5" />
                          <span>On post: &ldquo;{comment.postTitle}&rdquo;</span>
                        </div>
                        <p className="mt-2.5 text-sm text-slate-800 dark:text-slate-200">{comment.content}</p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <Button
                          size="sm"
                          onClick={() => setCommentToAction({ action: 'approve', comment })}
                          className="h-9 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-3.5"
                        >
                          <ThumbsUp className="mr-1.5 h-3.5 w-3.5" /> Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-9 rounded-xl border-destructive/40 text-destructive hover:bg-destructive/10 px-3.5"
                          onClick={() => setCommentToAction({ action: 'reject', comment })}
                        >
                          <ThumbsDown className="mr-1.5 h-3.5 w-3.5" /> Reject
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-12 text-center text-slate-500 dark:text-slate-400">
                <MessageSquare className="h-10 w-10 opacity-30" />
                <p className="mt-3 text-sm">No pending comments.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <AlertDialog open={!!commentToAction} onOpenChange={() => setCommentToAction(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              You are about to {commentToAction?.action} this comment. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleActionConfirm}
              className={
                commentToAction?.action === 'reject'
                  ? 'rounded-xl bg-destructive hover:bg-destructive/90'
                  : 'rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white'
              }
            >
              Confirm {commentToAction?.action}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
