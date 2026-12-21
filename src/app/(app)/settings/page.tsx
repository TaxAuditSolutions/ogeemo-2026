'use client';

import { useState, useEffect, useCallback } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Save, LoaderCircle, X, ArrowRight, Layers, Building2, LayoutDashboard } from "lucide-react";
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
      <form onSubmit={form.handleSubmit(onSubmit)} className="p-4 sm:p-6 space-y-6 max-w-6xl mx-auto">
        <header className="print:hidden flex justify-between items-center w-full max-w-4xl mx-auto mb-6">
          <div className="flex-1">
            <div className="flex items-center gap-3">
              <OgeemoIcon name="settings" className="h-9 w-9" />
              <div>
                <h1 className="text-2xl font-bold font-headline text-primary">Settings</h1>
                {/* Echoes the welcome door: Make It Your Own lands here. */}
                <p className="text-muted-foreground">Make it your own.</p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              {isSubmitting ? 'Saving...' : 'Save Changes'}
            </Button>
            <Button asChild variant="ghost" size="icon">
              <Link href="/action-manager" aria-label="Close settings">
                <X className="h-5 w-5" />
              </Link>
            </Button>
          </div>
        </header>
        <div className="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-6 items-start pb-20">
          <div className="space-y-6">
            <ProfileCard form={form} isLoading={isLoading} profile={profile} canEditCompanyName={canAccessUserManager(accessLevel)} />

            <Card className="border-primary/20 bg-primary/5 shadow-md">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <OgeemoIcon name="user-manager" className="h-7 w-7" />
                  <CardTitle>Team & Authority</CardTitle>
                </div>
                <CardDescription>
                  Manage your team's digital identities and secure access levels within the specialized User Manager.
                </CardDescription>
              </CardHeader>
              <CardFooter>
                <Button asChild className="w-full font-bold shadow-lg">
                  <Link href="/user-manager">
                    Open User Manager <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              </CardFooter>
            </Card>

            <Card className="border-primary/20 bg-primary/5 shadow-md">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <Layers className="h-6 w-6 text-primary" />
                  <CardTitle>Sidebar Layout</CardTitle>
                </div>
                <CardDescription>
                  Choose what the left sidebar shows. Your choice is saved immediately.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {([
                  ['grouped', 'Groups'],
                  ['fullMenu', 'Full Menu'],
                  ['dashboard', 'Shortcuts'],
                ] as [SidebarViewType, string][]).map(([value, label]) => (
                  <Button
                    key={value}
                    type="button"
                    variant={preferences?.defaultSidebarView === value ? 'default' : 'outline'}
                    aria-pressed={preferences?.defaultSidebarView === value}
                    disabled={!user || isLoadingPreferences || isSavingSidebarView}
                    onClick={() => applySidebarView(value)}
                    className="flex-1 min-w-[120px]"
                  >
                    {label}
                  </Button>
                ))}
              </CardContent>
            </Card>

            {/* Beta feedback: My Shortcuts (and its customize page) were hard
                to find - personalization access belongs in Settings. */}
            <Card className="border-primary/20 bg-primary/5 shadow-md">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <LayoutDashboard className="h-6 w-6 text-primary" />
                  <CardTitle>My Menu</CardTitle>
                </div>
                <CardDescription>
                  Your personal workspace landing: open it directly, or choose which shortcuts appear on it.
                </CardDescription>
              </CardHeader>
              <CardFooter className="flex flex-wrap gap-2">
                <Button asChild className="flex-1 min-w-[160px] font-bold shadow-lg">
                  <Link href="/action-manager">
                    Open My Menu <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild variant="outline" className="flex-1 min-w-[160px] font-bold">
                  <Link href="/action-manager/manage">
                    Manage Shortcuts <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              </CardFooter>
            </Card>

            <Card className="border-primary/20 bg-primary/5 shadow-md">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <Building2 className="h-6 w-6 text-primary" />
                  <CardTitle>Header &amp; Identity</CardTitle>
                </div>
                <CardDescription>
                  Choose which identity buttons appear in the header and on the home screen. Each button&apos;s tooltip says it can be turned off and on here.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {([
                  ['showWorkspaceButton', 'Workspace button'],
                  ['showRoleBadge', 'Role badge'],
                  ['showHomeBanner', 'Home workspace banner'],
                ] as const).map(([flag, label]) => {
                  const isOn = preferences?.[flag] ?? true;
                  return (
                    <div key={flag} className="flex items-center justify-between rounded-md border px-3 py-2">
                      <span className="text-sm">{label}</span>
                      <Button
                        type="button"
                        size="sm"
                        variant={isOn ? 'default' : 'outline'}
                        onClick={() => updatePreferences({ [flag]: !isOn })}
                        className="w-16"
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
