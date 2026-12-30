
'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/hooks/use-toast';
import { getUserProfile, updateUserProfile, type PlanningRitual } from '@/core/user-profile-service';
import { addMinutes, format, eachDayOfInterval, getDay, set, addDays, isWeekend, parseISO } from 'date-fns';
import { LoaderCircle, Save, ChevronLeft, Calendar as CalendarIcon } from 'lucide-react';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { addTask, deleteRitualTasks } from '@/services/project-service';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { CustomCalendar } from '@/components/ui/custom-calendar';
import { cn } from '@/lib/utils';
import { Checkbox } from '@/components/ui/checkbox';

type DayOfWeek = 'Sunday' | 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';
const daysOfWeek: DayOfWeek[] = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function PlanningRitualsPage() {
    const { user } = useAuth();
    const { toast } = useToast();
    const [isLoading, setIsLoading] = useState(true);
    const [isSavingDaily, setIsSavingDaily] = useState(false);
    const [isSavingWeekly, setIsSavingWeekly] = useState(false);

    // Initial state set to undefined/null to prevent hydration errors
    const [dailyRitual, setDailyRitual] = useState<Omit<PlanningRitual, 'day'>>({
        time: '17:00',
        duration: 25,
        repeatEnabled: false,
        repeatCount: 5,
    });
    const [date, setDate] = useState<Date | undefined>(undefined);
    const [isDailyPickerOpen, setIsDailyPickerOpen] = useState(false);

    const [weeklyRitual, setWeeklyRitual] = useState<PlanningRitual>({
        time: '15:00',
        day: 'Friday',
        duration: 90,
    });
    const [weeklyStartDate, setWeeklyStartDate] = useState<Date | undefined>(undefined);
    const [weeklyEndDate, setWeeklyEndDate] = useState<Date | undefined>(undefined);
    const [isWeeklyStartPickerOpen, setIsWeeklyStartPickerOpen] = useState(false);
    const [isWeeklyEndPickerOpen, setIsWeeklyEndPickerOpen] = useState(false);

    // Initialize values on client mount
    useEffect(() => {
        setDate(new Date());
    }, []);

    const loadSettings = useCallback(async () => {
        if (user) {
            setIsLoading(true);
            try {
                const profile = await getUserProfile(user.uid);
                if (profile?.preferences?.planningRituals) {
                    const { daily, weekly } = profile.preferences.planningRituals;
                    if (daily) setDailyRitual(prev => ({ ...prev, ...daily }));
                    if (weekly) setWeeklyRitual(weekly);
                }
            } catch (error) {
                console.error("Error loading settings:", error)
                toast({ variant: 'destructive', title: 'Error', description: 'Could not load your saved settings.' });
            } finally {
                setIsLoading(false);
            }
        } else {
            setIsLoading(false);
        }
    }, [user, toast]);

    useEffect(() => {
        loadSettings();
    }, [loadSettings]);
    
    const handleDailyDateSelect = (selectedDate: Date | undefined) => {
        setDate(selectedDate);
        if (selectedDate) {
            setIsDailyPickerOpen(false);
        }
    };

    const handleSaveDaily = async () => {
        if (!user) return;
        if (!date) {
            toast({ variant: 'destructive', title: 'Date Required', description: 'Please pick a starting date for the daily ritual.' });
            return;
        }

        setIsSavingDaily(true);
        try {
            const profile = await getUserProfile(user.uid);
            const existingPrefs = profile?.preferences || {};
            await updateUserProfile(user.uid, user.email || '', {
                preferences: { 
                    ...existingPrefs,
                    planningRituals: {
                        ...existingPrefs.planningRituals,
                        daily: dailyRitual,
                    } 
                },
            });

            await deleteRitualTasks(user.uid, 'daily');
            
            const [hoursStr, minutesStr] = dailyRitual.time.split(':');
            const hours = parseInt(hoursStr, 10);
            const minutes = parseInt(minutesStr, 10);

            if (isNaN(hours) || isNaN(minutes)) throw new Error("Invalid time format.");
            
            if (dailyRitual.repeatEnabled && typeof dailyRitual.repeatCount === 'number' && dailyRitual.repeatCount > 0) {
                let currentDate = new Date(date);
                let scheduled = 0;
                while (scheduled < dailyRitual.repeatCount) {
                    if (!isWeekend(currentDate)) {
                        const startTime = set(currentDate, { hours, minutes });
                        await addTask({
                            userId: user.uid,
                            title: 'Daily Wind-down & Plan',
                            start: startTime,
                            end: addMinutes(startTime, dailyRitual.duration),
                            status: 'todo',
                            isScheduled: true,
                            position: 0,
                            ritualType: 'daily'
                        });
                        scheduled++;
                    }
                    currentDate = addDays(currentDate, 1);
                }
                toast({ title: 'Daily Rituals Saved' });
            } else {
                const startTime = set(date, { hours, minutes });
                await addTask({
                    userId: user.uid,
                    title: 'Daily Wind-down & Plan',
                    start: startTime,
                    end: addMinutes(startTime, dailyRitual.duration),
                    status: 'todo',
                    isScheduled: true,
                    position: 0,
                    ritualType: 'daily'
                });
                toast({ title: 'Daily Ritual Saved' });
            }
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Save Failed', description: error.message });
        } finally {
            setIsSavingDaily(false);
        }
    };

    const handleSaveWeekly = async () => {
        if (!user || !weeklyStartDate || !weeklyEndDate) {
            toast({ variant: 'destructive', title: 'Data Required', description: 'Please fill all fields.' });
            return;
        }
        setIsSavingWeekly(true);
        try {
            const profile = await getUserProfile(user.uid);
            const existingPrefs = profile?.preferences || {};
            await updateUserProfile(user.uid, user.email || '', {
                preferences: { ...existingPrefs, planningRituals: { ...existingPrefs.planningRituals, weekly: weeklyRitual } },
            });
            
            await deleteRitualTasks(user.uid, 'weekly');

            const targetDayIndex = daysOfWeek.indexOf(weeklyRitual.day!);
            const allDaysInRange = eachDayOfInterval({ start: weeklyStartDate, end: weeklyEndDate });
            const targetDates = allDaysInRange.filter(d => getDay(d) === targetDayIndex);
            const [hoursStr, minutesStr] = weeklyRitual.time.split(':');
            const hours = parseInt(hoursStr, 10);
            const minutes = parseInt(minutesStr, 10);

            for (const d of targetDates) {
                const startTime = set(d, { hours, minutes });
                await addTask({
                    userId: user.uid,
                    title: 'Weekly Strategic Review & Plan',
                    start: startTime,
                    end: addMinutes(startTime, weeklyRitual.duration),
                    status: 'todo',
                    isScheduled: true,
                    position: 0,
                    ritualType: 'weekly'
                });
            }
            toast({ title: 'Weekly Ritual Saved' });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Save Failed', description: error.message });
        } finally {
            setIsSavingWeekly(false);
        }
    };

    if (isLoading) {
        return (
            <div className="flex min-h-[50vh] w-full items-center justify-center">
                <LoaderCircle className="h-8 w-8 animate-spin text-[#0c6b53] dark:text-emerald-400" />
            </div>
        );
    }

    return (
        <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
            <div className="print:hidden">
                <Link
                    href="/calendar"
                    className="inline-flex items-center gap-1 text-sm font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
                >
                    <ChevronLeft className="h-4 w-4" />
                    Back to Calendar
                </Link>
            </div>

            <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                        <OgeemoIcon name="planning-rituals" className="h-10 w-10" framed={false} />
                    </div>
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                            Planning Rituals
                        </h1>
                        <p className="mt-1 text-sm sm:text-base text-slate-500 dark:text-slate-400">
                            Schedule recurring daily wind-down and weekly review blocks on your calendar.
                        </p>
                    </div>
                </div>
            </header>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <Card className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                    <CardHeader className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-4">
                        <CardTitle className="text-base font-semibold text-[#23433a] dark:text-emerald-200">
                            Daily Wind-down
                        </CardTitle>
                        <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
                            Reserve a brief end-of-day block to wrap up tasks and plan tomorrow.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4 p-6">
                        <div className="space-y-2">
                            <Label className="text-slate-700 dark:text-slate-300">Start Date</Label>
                            <Popover open={isDailyPickerOpen} onOpenChange={setIsDailyPickerOpen}>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant="outline"
                                        className={cn(
                                            "h-10 w-full justify-start rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950 font-normal",
                                            !date && "text-slate-400 dark:text-slate-500"
                                        )}
                                    >
                                        <CalendarIcon className="mr-2 h-4 w-4 text-slate-400" />
                                        {date ? <span className="tabular-nums">{format(date, "PPP")}</span> : <span>Pick a date</span>}
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0">
                                    <CustomCalendar mode="single" selected={date} onSelect={handleDailyDateSelect} initialFocus />
                                </PopoverContent>
                            </Popover>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label className="text-slate-700 dark:text-slate-300">Time</Label>
                                <Input
                                    type="time"
                                    value={dailyRitual.time}
                                    onChange={e => setDailyRitual(p => ({ ...p, time: e.target.value }))}
                                    className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700 tabular-nums"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-slate-700 dark:text-slate-300">Duration</Label>
                                <Select
                                    value={String(dailyRitual.duration)}
                                    onValueChange={v => setDailyRitual(p => ({ ...p, duration: Number(v) }))}
                                >
                                    <SelectTrigger className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="15">15 min</SelectItem>
                                        <SelectItem value="25">25 min</SelectItem>
                                        <SelectItem value="30">30 min</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="flex items-center space-x-2.5 rounded-xl border border-slate-200/75 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-2.5">
                            <Checkbox
                                id="repeat-enabled"
                                checked={dailyRitual.repeatEnabled}
                                onCheckedChange={(checked) => setDailyRitual(p => ({ ...p, repeatEnabled: !!checked }))}
                            />
                            <Label htmlFor="repeat-enabled" className="cursor-pointer text-sm text-slate-700 dark:text-slate-300">
                                Repeat for <span className="tabular-nums font-medium">{dailyRitual.repeatCount}</span> weekdays
                            </Label>
                        </div>
                    </CardContent>
                    <CardFooter className="border-t border-slate-100 dark:border-slate-800/80 px-6 py-4">
                        <Button
                            onClick={handleSaveDaily}
                            disabled={isSavingDaily}
                            className="h-10 w-full rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white font-medium shadow-xs"
                        >
                            {isSavingDaily ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                            Save daily ritual
                        </Button>
                    </CardFooter>
                </Card>

                <Card className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                    <CardHeader className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-4">
                        <CardTitle className="text-base font-semibold text-[#23433a] dark:text-emerald-200">
                            Weekly Review
                        </CardTitle>
                        <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
                            Protect time each week to review progress and set upcoming priorities.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4 p-6">
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-2">
                                <Label className="text-slate-700 dark:text-slate-300">From</Label>
                                <Popover open={isWeeklyStartPickerOpen} onOpenChange={setIsWeeklyStartPickerOpen}>
                                    <PopoverTrigger asChild>
                                        <Button
                                            variant="outline"
                                            className={cn(
                                                "h-10 w-full justify-start rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950 font-normal",
                                                !weeklyStartDate && "text-slate-400 dark:text-slate-500"
                                            )}
                                        >
                                            <CalendarIcon className="mr-2 h-4 w-4 text-slate-400" />
                                            <span className="truncate tabular-nums">
                                                {weeklyStartDate ? format(weeklyStartDate, "PP") : "Start"}
                                            </span>
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0">
                                        <CustomCalendar
                                            mode="single"
                                            selected={weeklyStartDate}
                                            onSelect={d => { setWeeklyStartDate(d); setIsWeeklyStartPickerOpen(false); }}
                                            initialFocus
                                        />
                                    </PopoverContent>
                                </Popover>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-slate-700 dark:text-slate-300">To</Label>
                                <Popover open={isWeeklyEndPickerOpen} onOpenChange={setIsWeeklyEndPickerOpen}>
                                    <PopoverTrigger asChild>
                                        <Button
                                            variant="outline"
                                            className={cn(
                                                "h-10 w-full justify-start rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950 font-normal",
                                                !weeklyEndDate && "text-slate-400 dark:text-slate-500"
                                            )}
                                        >
                                            <CalendarIcon className="mr-2 h-4 w-4 text-slate-400" />
                                            <span className="truncate tabular-nums">
                                                {weeklyEndDate ? format(weeklyEndDate, "PP") : "End"}
                                            </span>
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0">
                                        <CustomCalendar
                                            mode="single"
                                            selected={weeklyEndDate}
                                            onSelect={d => { setWeeklyEndDate(d); setIsWeeklyEndPickerOpen(false); }}
                                            initialFocus
                                        />
                                    </PopoverContent>
                                </Popover>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label className="text-slate-700 dark:text-slate-300">Day</Label>
                                <Select
                                    value={weeklyRitual.day}
                                    onValueChange={v => setWeeklyRitual(p => ({ ...p, day: v as DayOfWeek }))}
                                >
                                    <SelectTrigger className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {daysOfWeek.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-slate-700 dark:text-slate-300">Time</Label>
                                <Input
                                    type="time"
                                    value={weeklyRitual.time}
                                    onChange={e => setWeeklyRitual(p => ({ ...p, time: e.target.value }))}
                                    className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700 tabular-nums"
                                />
                            </div>
                        </div>
                    </CardContent>
                    <CardFooter className="border-t border-slate-100 dark:border-slate-800/80 px-6 py-4">
                        <Button
                            onClick={handleSaveWeekly}
                            disabled={isSavingWeekly}
                            className="h-10 w-full rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white font-medium shadow-xs"
                        >
                            {isSavingWeekly ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                            Save weekly ritual
                        </Button>
                    </CardFooter>
                </Card>
            </div>
        </div>
    );
}
    
