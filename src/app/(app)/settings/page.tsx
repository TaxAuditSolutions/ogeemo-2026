'use client';

import { useState, useEffect, useCallback } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Save, LoaderCircle, ChevronLeft, ArrowRight, Layers, Building2, LayoutDashboard } from "lucide-react";
import { OgeemoIcon } from "@/components/icons/ogeemo-icons";
import { useSidebarView, type SidebarViewType } from "@/context/sidebar-view-context";
import { useUserPreferences } from "@/hooks/use-user-preferences";
import { PlanningRitualsCard } from "@/components/settings/planning-rituals-card";
import { ProfileCard } from "@/components/settings/profile-card";
import { PreferencesCard } from "@/components/settings/preferences-card";
import { VisualIdentityCard } from "@/components/settings/visual-identity-card";
import { DocumentBrandingCard } from "@/components/settings/document-branding-card";
import { CompanyInformationCard } from "@/components/settings/company-information-card";
import { Form } from '@/components/ui/form';
import { useAuth } from '@/context/auth-context';
import { getUserProfile, updateUserProfile, type UserProfile } from '@/core/user-profile-service';
import { getOrganization, updateOrganizationName } from '@/core/organization-service';
import { resolveOrgId } from '@/services/branding-service';
import { canAccessUserManager } from '@/core/rbac';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import { SiteImagesSettingsCard } from "@/components/settings/site-images-card";
import { DocumentNumberingCard } from "@/components/settings/document-numbering-card";
import { ReceiptOcrRulesCard } from "@/components/settings/receipt-ocr-rules-card";
import { Card, CardHeader, CardTitle, CardDescription, CardFooter, CardContent } from "@/components/ui/card";

const profileSchema = z.object({
  displayName: z.string().min(2, { message: "Name must be at least 2 characters." }).optional(),
  email: z.string().email({ message: "Please enter a valid email address." }).optional(),
  companyName: z.string().optional(),
  website: z.string().optional(),
  businessPhone: z.string().optional(),
  cellPhone: z.string().optional(),
  bestPhone: z.enum(['business', 'cell']).optional(),
  employeeNumber: z.string().optional(),
});

type ProfileFormData = z.infer<typeof profileSchema>;

export default function SettingsPage() {
  const { user, isLoading: isAuthLoading, accessLevel } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const { view: sidebarView, setView } = useSidebarView();
  const { preferences, updatePreferences, isLoading: isLoadingPreferences } = useUserPreferences();
  const [isSavingSidebarView, setIsSavingSidebarView] = useState(false);

  const applySidebarView = async (value: SidebarViewType) => {
    const previousView = sidebarView;
    setIsSavingSidebarView(true);
    setView(value);
    const saved = await updatePreferences({ defaultSidebarView: value });
    setIsSavingSidebarView(false);
    if (!saved) {
      setView(current => current === value ? previousView : current);
      toast({
        variant: "destructive",
        title: "Sidebar layout not saved",
        description: "Please try again.",
      });
    }
  };

  const form = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      displayName: '',
      email: '',
      companyName: '',
      website: '',
      businessPhone: '',
      cellPhone: '',
      bestPhone: 'cell',
      employeeNumber: '',
    },
  });

  const loadProfile = useCallback(async () => {
    if (user) {
      setIsLoading(true);
      try {
        const userProfile = await getUserProfile(user.uid);
        setProfile(userProfile);
        if (userProfile) {
          // Company name lives on the tenant, not the user profile. Resolve it through
          // the ACTIVE workspace (auth claim, falling back to profile org) so this field
          // always matches what the Company Information card displays and saves.
          let orgName = '';
          try {
            const activeOrgId = await resolveOrgId();
            if (activeOrgId) {
              orgName = (await getOrganization(activeOrgId))?.name || '';
            }
          } catch (orgError) {
            console.warn('Failed to load organization name:', orgError);
          }
          if (orgName) {
            form.reset({
              displayName: userProfile.displayName || user.displayName || '',
              email: userProfile.email || user.email || '',
              companyName: orgName,
              website: userProfile.website || '',
              businessPhone: userProfile.businessPhone || '',
              cellPhone: userProfile.cellPhone || '',
              bestPhone: userProfile.bestPhone || 'cell',
              employeeNumber: userProfile.employeeNumber || '',
            });
          } else {
            form.reset({
              displayName: userProfile.displayName || user.displayName || '',
              email: userProfile.email || user.email || '',
              companyName: userProfile.companyName || '',
              website: userProfile.website || '',
              businessPhone: userProfile.businessPhone || '',
              cellPhone: userProfile.cellPhone || '',
              bestPhone: userProfile.bestPhone || 'cell',
              employeeNumber: userProfile.employeeNumber || '',
            });
          }
        }
      } catch (error) {
        console.warn("Failed to load user profile:", error);
        toast({
          variant: "destructive",
          title: "Failed to load profile",
          description: "Could not retrieve your profile data.",
        });
      } finally {
        setIsLoading(false);
      }
    } else if (!isAuthLoading) {
      setIsLoading(false);
    }
  }, [user, isAuthLoading, form, toast]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  async function onSubmit(values: ProfileFormData) {
    if (!user) {
      toast({ variant: "destructive", title: "Not Authenticated", description: "You must be logged in to save settings." });
      return;
    }
    setIsSubmitting(true);
    let orgError: string | null = null;
    try {
      const { companyName, ...profileValues } = values;
      await updateUserProfile(user.uid, values.email || user.email || '', profileValues);

      // Only tenant admins may rename the organization (enforced by firestore.rules).
      // Target the ACTIVE workspace (auth claim) so the rename matches what this page
      // displays and what isRightTenant() checks. Kept in its own try/catch: the profile
      // above is already saved at this point, so a denied org read/rename must be
      // reported specifically, not as a total failure.
      const activeOrgId = await resolveOrgId();
      if (activeOrgId && canAccessUserManager(accessLevel) && companyName !== undefined) {
        try {
          const currentOrgName = (await getOrganization(activeOrgId))?.name || '';
          if (companyName !== currentOrgName) {
            await updateOrganizationName(activeOrgId, companyName);
          }
        } catch (orgErr: any) {
          orgError = orgErr?.message || 'Missing or insufficient permissions.';
          console.warn('Settings: company name could not be updated (profile was still saved):', orgErr);
        }
      }

      // Refresh local state after save to update the badge/ui
      const updated = await getUserProfile(user.uid);
      if (updated) setProfile(updated);

      if (orgError) {
        toast({
          variant: "destructive",
          title: "Profile Saved, Company Name Not Updated",
          description: `Your profile settings were saved, but the company name could not be saved: ${orgError}`,
        });
      } else {
        toast({
          title: "Settings Saved",
          description: "Your profile information has been updated successfully.",
        });
      }
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Save Failed",
        description: error.message || "An unknown error occurred while saving your profile.",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-8 sm:py-8"
      >
        <div className="print:hidden">
          <Link
            href="/action-manager"
            className="inline-flex items-center gap-1 text-sm font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
          >
            <ChevronLeft className="h-4 w-4" />
            Back to Activity Manager
          </Link>
        </div>

        <header className="print:hidden flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <OgeemoIcon name="settings" className="h-10 w-10" framed={false} />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                Settings
              </h1>
              <p className="mt-1 text-sm sm:text-base text-slate-500 dark:text-slate-400">
                Personalize your profile, sidebar layout, branding, and workspace preferences.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="submit"
              disabled={isSubmitting}
              className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-5 font-medium shadow-xs"
            >
              {isSubmitting ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              {isSubmitting ? 'Saving...' : 'Save changes'}
            </Button>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start pb-16">
          <div className="space-y-6">
            <ProfileCard form={form} isLoading={isLoading} profile={profile} canEditCompanyName={canAccessUserManager(accessLevel)} />

            <Card className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <CardHeader className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5">
                    <OgeemoIcon name="user-manager" className="h-6 w-6" framed={false} />
                  </div>
                  <div>
                    <CardTitle className="text-base font-semibold text-[#23433a] dark:text-emerald-200">
                      Team &amp; Authority
                    </CardTitle>
                    <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
                      Manage team members, roles, and access levels in User Manager.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardFooter className="px-6 py-4">
                <Button
                  asChild
                  className="h-10 w-full rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white font-medium shadow-xs"
                >
                  <Link href="/user-manager">
                    Open User Manager <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              </CardFooter>
            </Card>

            <Card className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <CardHeader className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0c6b53] dark:text-emerald-400">
                    <Layers className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle className="text-base font-semibold text-[#23433a] dark:text-emerald-200">
                      Sidebar Layout
                    </CardTitle>
                    <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
                      Choose what the left sidebar displays. Saved automatically.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2 p-6">
                {([
                  ['grouped', 'Groups'],
                  ['fullMenu', 'All'],
                  ['dashboard', 'Chips'],
                ] as [SidebarViewType, string][]).map(([value, label]) => {
                  const isActive = preferences?.defaultSidebarView === value;
                  return (
                    <Button
                      key={value}
                      type="button"
                      variant={isActive ? 'default' : 'outline'}
                      aria-pressed={isActive}
                      disabled={!user || isLoadingPreferences || isSavingSidebarView}
                      onClick={() => applySidebarView(value)}
                      className={
                        isActive
                          ? "h-10 flex-1 min-w-[110px] rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white font-medium shadow-xs"
                          : "h-10 flex-1 min-w-[110px] rounded-xl border-slate-200/90 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      }
                    >
                      {label}
                    </Button>
                  );
                })}
              </CardContent>
            </Card>

            {/* Personalization access in Settings */}
            <Card className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <CardHeader className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0c6b53] dark:text-emerald-400">
                    <LayoutDashboard className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle className="text-base font-semibold text-[#23433a] dark:text-emerald-200">
                      My Action Chips
                    </CardTitle>
                    <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
                      Choose, create, and arrange the Action Chips shown in your left navigation&apos;s Chips view.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardFooter className="flex flex-wrap gap-2.5 px-6 py-4">
                <Button
                  asChild
                  className="h-10 flex-1 min-w-[160px] rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white font-medium shadow-xs"
                >
                  <Link href="/action-manager/manage">
                    Open Action Chip Library <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  className="h-10 flex-1 min-w-[160px] rounded-xl border-slate-200/90 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
                >
                  <Link href="/action-chips-info">
                    Action Chip Guide <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              </CardFooter>
            </Card>

            <Card className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <CardHeader className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0c6b53] dark:text-emerald-400">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle className="text-base font-semibold text-[#23433a] dark:text-emerald-200">
                      Header &amp; Identity
                    </CardTitle>
                    <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
                      Choose which identity controls appear in the top header bar.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-2.5 p-6">
                {([
                  ['showWorkspaceButton', 'Workspace button'],
                  ['showRoleBadge', 'Role badge'],
                ] as const).map(([flag, label]) => {
                  const isOn = preferences?.[flag] ?? true;
                  return (
                    <div
                      key={flag}
                      className="flex items-center justify-between rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 px-4 py-2.5"
                    >
                      <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{label}</span>
                      <Button
                        type="button"
                        size="sm"
                        variant={isOn ? 'default' : 'outline'}
                        onClick={() => updatePreferences({ [flag]: !isOn })}
                        className={
                          isOn
                            ? "h-8 w-16 rounded-lg bg-[#0c6b53] hover:bg-[#095542] text-white"
                            : "h-8 w-16 rounded-lg border-slate-200 dark:border-slate-700"
                        }
                      >
                        {isOn ? 'On' : 'Off'}
                      </Button>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <PreferencesCard />
          </div>
          <div className="space-y-6">
            <CompanyInformationCard />
            <DocumentBrandingCard />
            <VisualIdentityCard />
            <PlanningRitualsCard />
            <SiteImagesSettingsCard />
            <DocumentNumberingCard />
            <ReceiptOcrRulesCard />
          </div>
        </div>
      </form>
    </Form>
  );
}
