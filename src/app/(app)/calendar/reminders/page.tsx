
'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LoaderCircle, ChevronLeft, Calendar as CalendarIcon, Save } from 'lucide-react';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { addTask } from '@/services/project-service';
import { format, set } from 'date-fns';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

function NewReminderForm() {
    const searchParams = useSearchParams();
    const router = useRouter();
    
    const [title, setTitle] = useState("");
    const [notes, setNotes] = useState("");
    
    const [startDate, setStartDate] = useState<Date | undefined>(new Date());
    const [startHour, setStartHour] = useState<string>(String(new Date().getHours()).padStart(2, '0'));
    const [startMinute, setStartMinute] = useState<string>(String(Math.floor(new Date().getMinutes() / 5) * 5).padStart(2, '0'));

    const [endDate, setEndDate] = useState<Date | undefined>(new Date());
    const [endHour, setEndHour] = useState<string>(String(new Date().getHours() + 1).padStart(2, '0'));
    const [endMinute, setEndMinute] = useState<string>(String(Math.floor(new Date().getMinutes() / 5) * 5).padStart(2, '0'));

    const [isStartPopoverOpen, setIsStartPopoverOpen] = useState(false);
    const [isEndPopoverOpen, setIsEndPopoverOpen] = useState(false);
    
    const [isSaving, setIsSaving] = useState(false);

    const { user } = useAuth();
    const { toast } = useToast();

    useEffect(() => {
        const initialTitle = searchParams.get('title');
        if (initialTitle) {
            setTitle(initialTitle);
        }
    }, [searchParams]);

    const hourOptions = Array.from({ length: 24 }, (_, i) => {
        const d = set(new Date(), { hours: i });
        return { value: String(i).padStart(2, '0'), label: format(d, 'h a') };
    });

    const minuteOptions = Array.from({ length: 12 }, (_, i) => {
        const minutes = i * 5;
        return { value: String(minutes).padStart(2, '0'), label: `:${minutes.toString().padStart(2, '0')}` };
    });
    
    const handleSaveReminder = async () => {
        if (!user || !title.trim() || !startDate) {
            toast({ variant: 'destructive', title: 'Missing Information', description: 'Please provide a title and start date for the reminder.' });
            return;
        }
        
        setIsSaving(true);
        try {
            const finalStartDate = set(startDate, { hours: parseInt(startHour), minutes: parseInt(startMinute) });
            
            let finalEndDate: Date;
            const finalEndDateDatePart = endDate || finalStartDate;
            const finalEndHour = endHour || startHour;
            const finalEndMinute = endMinute || startMinute;
            
            finalEndDate = set(finalEndDateDatePart, { hours: parseInt(finalEndHour), minutes: parseInt(finalEndMinute) });

            if (finalEndDate <= finalStartDate) {
                finalEndDate = new Date(finalStartDate.getTime() + 30 * 60000); // Default to 30 min duration
            }

            const reminderData = {
                title: `Reminder: ${title}`,
                description: notes,
                start: finalStartDate,
                end: finalEndDate,
                status: 'todo' as const,
                position: 0,
                userId: user.uid,
                isScheduled: true,
            };
            
            await addTask(reminderData);
            
            toast({ title: 'Reminder Saved', description: `Your reminder has been added to the calendar.` });
            router.push('/calendar');

        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Save Failed', description: error.message });
            setIsSaving(false);
        }
    };
    
    return (
        <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
            <div>
                <Link
                    href="/calendar"
                    className="inline-flex items-center gap-1 text-sm font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
                >
                    <ChevronLeft className="h-4 w-4" />
                    Back to Calendar
                </Link>
            </div>

            <header className="flex items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                    <OgeemoIcon name="create-reminder" className="h-10 w-10" framed={false} />
                </div>
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                        Create Reminder
                    </h1>
                    <p className="mt-1 text-sm sm:text-base text-slate-500 dark:text-slate-400">
                        Schedule a timed reminder directly onto your Ogeemo calendar.
                    </p>
                </div>
            </header>

            <Card className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                <CardHeader className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-4">
                    <CardTitle className="text-base font-semibold text-[#23433a] dark:text-emerald-200">
                        Reminder Details
                    </CardTitle>
                    <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
                        Set the title, schedule window, and any optional notes.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5 p-6">
                    <div className="space-y-2">
                        <Label htmlFor="reminder-title" className="text-slate-700 dark:text-slate-300">Reminder Title</Label>
                        <Input
                            id="reminder-title"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            placeholder="e.g., Follow up on client proposal"
                            className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700"
                        />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label className="text-slate-700 dark:text-slate-300">Start Time</Label>
                            <Popover open={isStartPopoverOpen} onOpenChange={setIsStartPopoverOpen}>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant="outline"
                                        className={cn(
                                            "h-10 w-full justify-start rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950 text-left font-normal",
                                            !startDate && "text-slate-400 dark:text-slate-500"
                                        )}
                                    >
                                        <CalendarIcon className="mr-2 h-4 w-4 text-slate-400" />
                                        {startDate ? <span className="tabular-nums">{format(startDate, "PPP")}</span> : <span>Pick a start date</span>}
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                    <Calendar mode="single" selected={startDate} onSelect={(date) => { setStartDate(date); setIsStartPopoverOpen(false); }} initialFocus />
                                </PopoverContent>
                            </Popover>
                            <div className="flex gap-2">
                                <Select value={startHour} onValueChange={setStartHour}>
                                    <SelectTrigger className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700 tabular-nums"><SelectValue /></SelectTrigger>
                                    <SelectContent>{hourOptions.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                                </Select>
                                <Select value={startMinute} onValueChange={setStartMinute}>
                                    <SelectTrigger className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700 tabular-nums"><SelectValue /></SelectTrigger>
                                    <SelectContent>{minuteOptions.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label className="text-slate-700 dark:text-slate-300">End Time</Label>
                            <Popover open={isEndPopoverOpen} onOpenChange={setIsEndPopoverOpen}>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant="outline"
                                        className={cn(
                                            "h-10 w-full justify-start rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950 text-left font-normal",
                                            !endDate && "text-slate-400 dark:text-slate-500"
                                        )}
                                    >
                                        <CalendarIcon className="mr-2 h-4 w-4 text-slate-400" />
                                        {endDate ? <span className="tabular-nums">{format(endDate, "PPP")}</span> : <span>Pick an end date</span>}
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="start">
                                    <Calendar mode="single" selected={endDate} onSelect={(date) => { setEndDate(date); setIsEndPopoverOpen(false); }} initialFocus />
                                </PopoverContent>
                            </Popover>
                            <div className="flex gap-2">
                                <Select value={endHour} onValueChange={setEndHour}>
                                    <SelectTrigger className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700 tabular-nums"><SelectValue /></SelectTrigger>
                                    <SelectContent>{hourOptions.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                                </Select>
                                <Select value={endMinute} onValueChange={setValue => setEndMinute(setValue)}>
                                    <SelectTrigger className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700 tabular-nums"><SelectValue /></SelectTrigger>
                                    <SelectContent>{minuteOptions.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                                </Select>
                            </div>
                        </div>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="reminder-notes" className="text-slate-700 dark:text-slate-300">Notes (Optional)</Label>
                        <Textarea
                            id="reminder-notes"
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            rows={3}
                            placeholder="Add helpful context or a checklist..."
                            className="rounded-xl border-slate-200/90 dark:border-slate-700"
                        />
                    </div>
                </CardContent>
                <CardFooter className="flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800/80 px-6 py-4">
                    <Button asChild variant="outline" className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700">
                        <Link href="/calendar">Cancel</Link>
                    </Button>
                    <Button
                        onClick={handleSaveReminder}
                        disabled={isSaving}
                        className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-5 font-medium shadow-xs"
                    >
                        {isSaving ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                        Save reminder
                    </Button>
                </CardFooter>
            </Card>
        </div>
    );
}

export default function NewReminderPage() {
    return (
        <Suspense fallback={
            <div className="flex min-h-[50vh] w-full items-center justify-center p-4">
                <LoaderCircle className="h-9 w-9 animate-spin text-[#0c6b53] dark:text-emerald-400" />
            </div>
        }>
            <NewReminderForm />
        </Suspense>
    );
}
