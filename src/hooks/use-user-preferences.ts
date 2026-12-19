
'use client';

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/context/auth-context';
import { getUserProfile, updateUserProfile, UserProfile } from '@/core/user-profile-service';

/**
 * @fileOverview A global state singleton for user preferences.
 * This ensures that updates made in one component (e.g., Settings)
 * are reflected instantly in others (e.g., Sidebar or ThemeOrchestrator)
 * without requiring a page refresh.
 */

const defaultPreferences: UserProfile['preferences'] = {
    showDictationButton: true,
    showDashboardFrame: true,
    showWorkspaceButton: true,
    showRoleBadge: true,
    showHomeBanner: true,
    // Global kill-switch for hover tooltips (Settings > Preferences > Button Tips).
    showButtonTips: true,
    defaultSidebarView: 'grouped',
    // Active sidebar workflow (Workflows page); null = default Workspace.
    activeWorkflowId: null as string | null,
    // Manage Shortcuts > Available Shortcuts chip view:
    // 'grouped' (default, group headings) or 'all' (one flat list).
    actionChipView: 'grouped',
    shortcutsExpanded: false,
    themeColors: {
        primary: '#1E8E86',
        background: '#ffffff',
        sidebar: '#1e293b',
        header: '#3DD5C0',
        border: '#8b5d38',
    },
    planningRituals: {
        daily: { time: '17:00', duration: 25, repeatEnabled: false, repeatCount: 5 },
        weekly: { day: 'Friday', time: '15:00', duration: 90 },
    }
};

// Internal module-level state to share across hook instances
let globalPrefs: UserProfile['preferences'] = defaultPreferences;
let globalLoading = true;
let currentUserId: string | null = null;
const listeners = new Set<(prefs: UserProfile['preferences'], loading: boolean) => void>();

export function useUserPreferences() {
    const { user, isLoading: isAuthLoading } = useAuth();
    const [preferences, setPreferences] = useState<UserProfile['preferences']>(globalPrefs);
    const [isLoading, setIsLoading] = useState<boolean>(globalLoading);

    const notify = useCallback(() => {
        listeners.forEach(l => l(globalPrefs, globalLoading));
    }, []);

    const fetchPreferences = useCallback(async (userId: string) => {
        globalLoading = true;
        notify();
        try {
            const profile = await getUserProfile(userId);
            if (currentUserId !== userId) return;
            if (profile?.preferences) {
                const loadedThemeColors = { ...defaultPreferences?.themeColors, ...(profile.preferences.themeColors || {}) };
                let needsUpdate = false;

                // Migrate legacy blue color from Firestore to the new default medium brown color
                if (loadedThemeColors.border === '#0000ff') {
                    loadedThemeColors.border = '#8b5d38';
                    needsUpdate = true;
                }

                // Merge loaded preferences with defaults
                globalPrefs = {
                    ...defaultPreferences,
                    ...profile.preferences,
                    themeColors: loadedThemeColors,
                    planningRituals: {
                        ...defaultPreferences?.planningRituals,
                        ...(profile.preferences.planningRituals || {}),
                        daily: { ...defaultPreferences?.planningRituals?.daily, ...(profile.preferences.planningRituals?.daily || {}) },
                        weekly: { ...defaultPreferences?.planningRituals?.weekly, ...(profile.preferences.planningRituals?.weekly || {}) },
                    }
                };

                if (needsUpdate) {
                    // Migration writes must not poison the load: if this fails
                    // (e.g. a rules denial), still keep the loaded prefs below
                    // instead of falling back to defaults on every login.
                    try {
                        await updateUserProfile(userId, profile.email || '', { preferences: globalPrefs });
                    } catch (migrationError) {
                        console.error('useUserPreferences: migration write failed', migrationError);
                    }
                }
            }
        } catch (error) {
            console.error("useUserPreferences: Load failed", error);
        } finally {
            if (currentUserId === userId) {
                globalLoading = false;
                notify();
            }
        }
    }, [notify]);

    useEffect(() => {
        const listener = (p: UserProfile['preferences'], l: boolean) => {
            setPreferences(p);
            setIsLoading(l);
        };
        listeners.add(listener);
        listener(globalPrefs, globalLoading);

        // Load data if user changes
        if (user && user.uid !== currentUserId) {
            currentUserId = user.uid;
            globalPrefs = defaultPreferences;
            fetchPreferences(user.uid);
        } else if (!user) {
            currentUserId = null;
            globalPrefs = defaultPreferences;
            globalLoading = false;
            notify();
        }

        return () => {
            listeners.delete(listener);
        };
    }, [user, fetchPreferences, notify]);

    const updatePreferences = async (newPrefs: Partial<UserProfile['preferences']>): Promise<boolean> => {
        if (!user) return false;

        // 1. Optimistic Global Update (kept for revert if persistence fails)
        const previousPrefs = globalPrefs;
        globalPrefs = { ...globalPrefs, ...newPrefs };
        notify();

        // 2. Persist to Firestore
        try {
            await updateUserProfile(user.uid, user.email || '', { preferences: globalPrefs });
            return true;
        } catch (error) {
            console.error("useUserPreferences: Persistence failed", error);
            // Roll back the optimistic update so the UI reflects reality.
            // A silent failure here is how "it saved but came back after
            // reload" bugs hide (e.g. the welcome page's active workflow).
            if (currentUserId === user.uid) {
                globalPrefs = previousPrefs;
                notify();
            }
            return false;
        }
    };

    return { 
        preferences, 
        updatePreferences, 
        isLoading: isAuthLoading || (user ? isLoading || currentUserId !== user.uid : false),
        loadPreferences: () => user && fetchPreferences(user.uid) 
    };
}
