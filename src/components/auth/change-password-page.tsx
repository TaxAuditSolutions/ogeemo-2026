'use client';

import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { updateUserAuth } from '@/core/user-profile-service';
import { LoaderCircle, Eye, EyeOff, ChevronLeft, KeyRound } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { passwordConfirmationSchema } from '@/lib/password-policy';

const passwordSchema = passwordConfirmationSchema;

type PasswordFormData = z.infer<typeof passwordSchema>;

export function ChangePasswordPage() {
    const [isSaving, setIsSaving] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const { toast } = useToast();
    const { user } = useAuth();
    const router = useRouter();

    const form = useForm<PasswordFormData>({
        resolver: zodResolver(passwordSchema),
        defaultValues: { password: '', confirmPassword: '' },
    });

    const onSubmit = async (values: PasswordFormData) => {
        if (!user) {
            toast({ variant: 'destructive', title: 'No User Logged In' });
            return;
        }
        setIsSaving(true);
        try {
            const result = await updateUserAuth(user.uid, { password: values.password });
            console.log('Password update function returned successfully with result:', result);
            toast({ title: 'Password Updated', description: `Your password has been changed successfully.` });
            form.reset();
            // Optional: Redirect after success or just stay on page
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
        <div className="mx-auto w-full max-w-2xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
            <div>
                <Link
                    href="/settings"
                    className="inline-flex items-center gap-1 text-sm font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
                >
                    <ChevronLeft className="h-4 w-4" />
                    Back to Settings
                </Link>
            </div>

            <header className="flex items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                    <KeyRound className="h-7 w-7 text-[#0c6b53] dark:text-emerald-400" />
                </div>
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                        Change Password
                    </h1>
                    <p className="mt-1 text-sm sm:text-base text-slate-500 dark:text-slate-400">
                        Choose a strong new password to keep your account secure.
                    </p>
                </div>
            </header>

            <Card className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                <CardHeader className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-4">
                    <CardTitle className="text-base font-semibold text-[#23433a] dark:text-emerald-200">
                        Account Security
                    </CardTitle>
                    <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
                        Enter and confirm your new password below.
                    </CardDescription>
                </CardHeader>
                <CardContent className="p-6">
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                            <FormField
                                control={form.control}
                                name="password"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-slate-700 dark:text-slate-300">New Password</FormLabel>
                                        <FormControl>
                                            <div className="relative">
                                                <Input
                                                    type={showPassword ? 'text' : 'password'}
                                                    placeholder="••••••••"
                                                    className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700 pr-10"
                                                    {...field}
                                                />
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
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
                            <FormField
                                control={form.control}
                                name="confirmPassword"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-slate-700 dark:text-slate-300">Confirm Password</FormLabel>
                                        <FormControl>
                                            <div className="relative">
                                                <Input
                                                    type={showPassword ? 'text' : 'password'}
                                                    placeholder="••••••••"
                                                    className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700"
                                                    {...field}
                                                />
                                            </div>
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <div className="flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800/80 pt-4">
                                <Button
                                    type="button"
                                    variant="outline"
                                    asChild
                                    disabled={isSaving}
                                    className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700"
                                >
                                    <Link href="/settings">Cancel</Link>
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={isSaving}
                                    className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-5 font-medium shadow-xs"
                                >
                                    {isSaving && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
                                    Save password
                                </Button>
                            </div>
                        </form>
                    </Form>
                </CardContent>
            </Card>
        </div>
    );
}
