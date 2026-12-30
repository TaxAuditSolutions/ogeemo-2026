
'use client';

import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { type UserProfile } from '@/core/user-profile-service';
import { updateUserAuth } from '@/core/user-profile-service';
import { LoaderCircle, Eye, EyeOff } from 'lucide-react';
import { strongPasswordSchema } from '@/lib/password-policy';

const passwordSchema = z.object({
  password: strongPasswordSchema,
});

type PasswordFormData = z.infer<typeof passwordSchema>;

interface ChangePasswordDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  user: UserProfile | null;
  onPasswordChanged: () => void;
}

export function ChangePasswordDialog({ isOpen, onOpenChange, user, onPasswordChanged }: ChangePasswordDialogProps) {
  const [isSaving, setIsSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { toast } = useToast();

  const form = useForm<PasswordFormData>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: '' },
  });

  useEffect(() => {
    if (isOpen) {
      form.reset({ password: '' });
    }
  }, [isOpen, form]);

  const onSubmit = async (values: PasswordFormData) => {
    if (!user) {
      toast({ variant: 'destructive', title: 'No User Selected' });
      return;
    }
    setIsSaving(true);
    try {
      const result = await updateUserAuth(user.id, { password: values.password });
      console.log('Password update function returned successfully with result:', result);
      toast({ title: 'Password Updated', description: `The password for ${user.displayName} has been changed.` });
      onPasswordChanged();
      onOpenChange(false);
    } catch (error: any) {
      console.error('Password update failed. Full error object:', error);
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: `Code: ${error.code || 'N/A'}. Message: ${error.message || 'An unknown error occurred.'}. Details: ${JSON.stringify(error.details)}`
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl border-slate-200/85 dark:border-slate-800 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100">
            Change Password
          </DialogTitle>
          <DialogDescription className="text-sm text-slate-500 dark:text-slate-400">
            Set a new password for{' '}
            <strong className="font-semibold text-slate-900 dark:text-slate-100">
              {user?.displayName || user?.email}
            </strong>
            .
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 pt-2">
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
                    New password
                  </FormLabel>
                  <FormControl>
                    <div className="relative">
                      <Input
                        type={showPassword ? 'text' : 'password'}
                        placeholder="••••••••"
                        className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 pr-10"
                        {...field}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8 text-slate-400 hover:text-slate-700 hover:bg-transparent"
                        onClick={() => setShowPassword(!showPassword)}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </Button>
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isSaving}
                className="h-10 rounded-lg border-slate-200/90 dark:border-slate-700 px-5"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSaving}
                className="h-10 rounded-lg bg-[#0c6b53] hover:bg-[#095542] text-white px-5 font-semibold"
              >
                {isSaving && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
                Save password
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
