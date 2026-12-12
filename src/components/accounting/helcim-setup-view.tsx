'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  ExternalLink,
  KeyRound,
  LoaderCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AccountingPageHeader } from '@/components/accounting/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/hooks/use-toast';
import {
  getHelcimIntegrationOverview,
  submitHelcimPrefillApplication,
  verifyAndSaveHelcimToken,
} from '@/app/actions/helcim-actions';
import {
  HELCIM_ENTITY_TYPE_OPTIONS,
  type HelcimApplicationFormInput,
  type HelcimBusinessEntityType,
  type HelcimConnectionStatus,
  type HelcimCountryCode,
  type HelcimCurrencyCode,
  type HelcimVolumeTier,
} from '@/lib/helcim-onboarding';
import { resolveDefaultExpanded, type RolePresetId } from '@/lib/progressive-disclosure';
import { cn } from '@/lib/utils';

const EMPTY_FORM: HelcimApplicationFormInput = {
  firstName: '',
  lastName: '',
  emailAddress: '',
  businessPhone: '',
  businessOperatingName: '',
  legalBusinessName: '',
  businessEntityType: 'SOLE_PROPRIETORSHIP',
  country: 'CA',
  currency: 'CAD',
  streetAddress: '',
  city: '',
  provinceState: '',
  postalCode: '',
  businessDescription: '',
  estimatedMonthlyVolume: '$0–$10K',
};

export function HelcimSetupView({ rolePreset = 'default' }: { rolePreset?: RolePresetId } = {}) {
  const { toast } = useToast();

  const [isLoading, setIsLoading] = React.useState(true);
  const [status, setStatus] = React.useState<HelcimConnectionStatus>('NOT_CONNECTED');
  const [tokenMask, setTokenMask] = React.useState<string | undefined>(undefined);
  const [connectedAccountId, setConnectedAccountId] = React.useState<string | undefined>(undefined);
  const [handoffUrl, setHandoffUrl] = React.useState<string | undefined>(undefined);

  const [form, setForm] = React.useState<HelcimApplicationFormInput>(EMPTY_FORM);
  const [isSubmittingPrefill, setIsSubmittingPrefill] = React.useState(false);

  const [showProcessingProfile, setShowProcessingProfile] = React.useState(() =>
    resolveDefaultExpanded('helcimProcessingProfile', rolePreset),
  );
  const [showManualTokenSection, setShowManualTokenSection] = React.useState(() =>
    resolveDefaultExpanded('helcimManualToken', rolePreset),
  );
  const [apiToken, setApiToken] = React.useState('');
  const [isVerifyingToken, setIsVerifyingToken] = React.useState(false);

  const loadOverview = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const overview = await getHelcimIntegrationOverview();
      setStatus(overview.status);
      setTokenMask(overview.tokenMask);
      setConnectedAccountId(overview.connectedAccountId);
      setHandoffUrl(overview.handoffUrl);
      setForm(overview.prefillDefaults);
      if (overview.prefillDefaults.businessDescription) {
        setShowProcessingProfile(true);
      }
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could Not Load Helcim Settings',
        description: error?.message || 'Please try again.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleSubmitPrefill = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSubmittingPrefill(true);
    try {
      const result = await submitHelcimPrefillApplication(form);
      setStatus(result.status);
      setConnectedAccountId(result.connectedAccountId);
      setHandoffUrl(result.handoffUrl);
      toast({
        title: 'Business Profile Prepared for Helcim',
        description: result.submittedToHelcimApi
          ? 'Your merchant application has been pre-filled with Helcim. Click the handoff button below to finish verification.'
          : 'Your business profile is saved. Click below to open Helcim registration or paste an API token once approved.',
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Check Application Details',
        description: error?.message || 'Please review all required fields.',
      });
    } finally {
      setIsSubmittingPrefill(false);
    }
  };

  const handleVerifyToken = async () => {
    if (!apiToken.trim()) {
      toast({
        variant: 'destructive',
        title: 'API Token Required',
        description: 'Paste your Helcim Merchant API Token first.',
      });
      return;
    }
    setIsVerifyingToken(true);
    try {
      const res = await verifyAndSaveHelcimToken(apiToken);
      setStatus(res.status);
      setTokenMask(res.tokenMask);
      setApiToken('');
      toast({
        title: 'Helcim Account Connected',
        description: `Verified and saved Merchant API Token (${res.tokenMask}). Client invoices are ready for online payment.`,
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Token Verification Failed',
        description: error?.message || 'Could not verify token with Helcim.',
      });
    } finally {
      setIsVerifyingToken(false);
    }
  };

  const availableEntityTypes = React.useMemo(
    () =>
      HELCIM_ENTITY_TYPE_OPTIONS.filter(
        (opt) => opt.country === 'ALL' || opt.country === form.country,
      ),
    [form.country],
  );

  if (isLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <LoaderCircle className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 space-y-6 text-black min-h-full bg-muted/5">
      <AccountingPageHeader pageTitle="Helcim Online Payment Setup" />

      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
              <Sparkles className="h-4 w-4" /> Ogeemo Digital Payment Rail
            </div>
            <h1 className="text-3xl font-bold font-headline text-primary tracking-tight mt-1">
              Helcim Merchant Onboarding &amp; Payment Setup
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Pre-fill your Helcim application from your Ogeemo business profile or connect an existing Helcim API token.
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/accounting/bank-statements">
              <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Bank &amp; Credit Card Accounts
            </Link>
          </Button>
        </div>

        <Card className="border-primary/20 bg-primary/5 shadow-sm">
          <CardContent className="p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div
                className={cn(
                  'rounded-xl border p-3.5 flex items-start gap-2.5 bg-background',
                  status !== 'NOT_CONNECTED' ? 'border-green-400 bg-green-50/70' : 'border-primary ring-1 ring-primary',
                )}
              >
                <CheckCircle2
                  className={cn(
                    'h-4 w-4 shrink-0 mt-0.5',
                    status !== 'NOT_CONNECTED' ? 'text-green-600' : 'text-primary',
                  )}
                />
                <div>
                  <p className="font-bold text-foreground">1. Ogeemo Business Profile Prepared</p>
                  <p className="text-muted-foreground mt-0.5">
                    Auto-populated from your Organization &amp; User profile.
                  </p>
                </div>
              </div>

              <div
                className={cn(
                  'rounded-xl border p-3.5 flex items-start gap-2.5 bg-background',
                  status === 'PENDING_REGISTRATION'
                    ? 'border-primary ring-1 ring-primary bg-primary/5'
                    : status === 'CONNECTED'
                      ? 'border-green-400 bg-green-50/70'
                      : 'border-muted',
                )}
              >
                <CreditCard
                  className={cn(
                    'h-4 w-4 shrink-0 mt-0.5',
                    status === 'CONNECTED' ? 'text-green-600' : 'text-primary',
                  )}
                />
                <div>
                  <p className="font-bold text-foreground">2. Final Identity &amp; Bank Deposit Verification on Helcim</p>
                  <p className="text-muted-foreground mt-0.5">
                    Complete KYC &amp; bank settlement details on Helcim&apos;s secure portal.
                  </p>
                </div>
              </div>

              <div
                className={cn(
                  'rounded-xl border p-3.5 flex items-start gap-2.5 bg-background',
                  status === 'CONNECTED' ? 'border-green-400 bg-green-50/70' : 'border-muted',
                )}
              >
                <ShieldCheck
                  className={cn(
                    'h-4 w-4 shrink-0 mt-0.5',
                    status === 'CONNECTED' ? 'text-green-600' : 'text-muted-foreground',
                  )}
                />
                <div>
                  <p className="font-bold text-foreground">3. Automatic Connection to BKS Ledger</p>
                  <p className="text-muted-foreground mt-0.5">
                    {status === 'CONNECTED'
                      ? `Connected (${tokenMask || 'Active'}) — Client invoices ready.`
                      : 'Client invoice payments automatically settle into BKS Ledger.'}
                  </p>
                </div>
              </div>
            </div>
            {status === 'PENDING_REGISTRATION' && handoffUrl && (
              <div className="rounded-xl border border-primary/30 bg-background p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge className="bg-primary text-primary-foreground text-[10px]">Ready for Handoff</Badge>
                    {connectedAccountId && (
                      <span className="font-mono text-[11px] text-muted-foreground">ID: {connectedAccountId}</span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Your business details have been securely pre-filled with Helcim. Click below to finish your final banking deposit and identity verification on Helcim&apos;s secure portal (typically reviewed within 1 business day). Once approved, Ogeemo will automatically link your account.
                  </p>
                </div>
                <Button asChild className="shrink-0 font-bold">
                  <a href={handoffUrl} target="_blank" rel="noopener noreferrer">
                    Continue on Helcim Portal <ExternalLink className="ml-2 h-4 w-4" />
                  </a>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-md border-primary/10">
          <CardHeader className="border-b bg-muted/15">
            <CardTitle className="text-lg">
              Step 1: Confirm Your Pre-Filled Merchant Profile
            </CardTitle>
            <CardDescription className="text-xs">
              We auto-populated these fields from your Ogeemo workspace so you don&apos;t have to re-type them on Helcim.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6">
            <form onSubmit={handleSubmitPrefill} className="space-y-6">
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-primary">
                  1. Primary Contact &amp; Login Info
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="hc-first-name">First Name</Label>
                    <Input
                      id="hc-first-name"
                      value={form.firstName}
                      onChange={(e) => setForm((p) => ({ ...p, firstName: e.target.value }))}
                      placeholder="First name"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="hc-last-name">Last Name</Label>
                    <Input
                      id="hc-last-name"
                      value={form.lastName}
                      onChange={(e) => setForm((p) => ({ ...p, lastName: e.target.value }))}
                      placeholder="Last name"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="hc-email">Email Address</Label>
                    <Input
                      id="hc-email"
                      type="email"
                      value={form.emailAddress}
                      onChange={(e) => setForm((p) => ({ ...p, emailAddress: e.target.value }))}
                      placeholder="you@company.com"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="hc-phone">Business Phone (10-digit, no +1)</Label>
                    <Input
                      id="hc-phone"
                      value={form.businessPhone}
                      onChange={(e) => setForm((p) => ({ ...p, businessPhone: e.target.value }))}
                      placeholder="403-123-4567"
                      required
                    />
                  </div>
                </div>
              </div>


              <Separator />

              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-primary">
                  2. Business Legal &amp; Operating Details
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="hc-dba">Business Operating / DBA Name</Label>
                    <Input
                      id="hc-dba"
                      value={form.businessOperatingName}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          businessOperatingName: e.target.value,
                          legalBusinessName:
                            !p.legalBusinessName || p.legalBusinessName === p.businessOperatingName
                              ? e.target.value
                              : p.legalBusinessName,
                        }))
                      }
                      placeholder="e.g., Acme Field Services"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="hc-legal">Legal Business Name</Label>
                    <Input
                      id="hc-legal"
                      value={form.legalBusinessName}
                      onChange={(e) => setForm((p) => ({ ...p, legalBusinessName: e.target.value }))}
                      placeholder="Defaults to Operating Name"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label>Business Entity Type</Label>
                    <Select
                      value={form.businessEntityType}
                      onValueChange={(v) =>
                        setForm((p) => ({ ...p, businessEntityType: v as HelcimBusinessEntityType }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {availableEntityTypes.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Country</Label>
                      <Select
                        value={form.country}
                        onValueChange={(v) => {
                          const nextCountry = v as HelcimCountryCode;
                          setForm((p) => ({
                            ...p,
                            country: nextCountry,
                            currency: nextCountry === 'US' ? 'USD' : 'CAD',
                          }));
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="CA">Canada (CA)</SelectItem>
                          <SelectItem value="US">United States (US)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Currency</Label>
                      <Select
                        value={form.currency}
                        onValueChange={(v) => setForm((p) => ({ ...p, currency: v as HelcimCurrencyCode }))}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="CAD">CAD ($)</SelectItem>
                          <SelectItem value="USD">USD ($)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-1">
                  <div className="sm:col-span-2 space-y-1.5">
                    <Label htmlFor="hc-street">Business Street Address</Label>
                    <Input
                      id="hc-street"
                      value={form.streetAddress}
                      onChange={(e) => setForm((p) => ({ ...p, streetAddress: e.target.value }))}
                      placeholder="123 Main St SW"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="hc-city">City</Label>
                    <Input
                      id="hc-city"
                      value={form.city}
                      onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
                      placeholder={form.country === 'CA' ? 'Calgary' : 'Austin'}
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="hc-prov">{form.country === 'CA' ? 'Province' : 'State'}</Label>
                      <Input
                        id="hc-prov"
                        value={form.provinceState}
                        onChange={(e) => setForm((p) => ({ ...p, provinceState: e.target.value }))}
                        placeholder={form.country === 'CA' ? 'AB' : 'TX'}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="hc-postal">{form.country === 'CA' ? 'Postal Code' : 'ZIP Code'}</Label>
                      <Input
                        id="hc-postal"
                        value={form.postalCode}
                        onChange={(e) => setForm((p) => ({ ...p, postalCode: e.target.value }))}
                        placeholder={form.country === 'CA' ? 'T2P 1J9' : '78701'}
                        required
                      />
                    </div>
                  </div>
                </div>
              </div>

              <Separator />

              <div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-xs font-semibold text-primary hover:bg-primary/5"
                  onClick={() => setShowProcessingProfile((prev) => !prev)}
                >
                  {showProcessingProfile ? (
                    <>
                      <ChevronUp className="mr-1.5 h-3.5 w-3.5" />
                      Hide Processing Profile (Optional Helper Fields)
                    </>
                  ) : (
                    <>
                      <ChevronDown className="mr-1.5 h-3.5 w-3.5" />
                      + Add Processing Profile (Industry &amp; Estimated Monthly Volume)
                    </>
                  )}
                </Button>

                {showProcessingProfile && (
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border bg-muted/20 p-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="hc-desc">Brief Business Description / Industry</Label>
                      <Input
                        id="hc-desc"
                        value={form.businessDescription || ''}
                        onChange={(e) => setForm((p) => ({ ...p, businessDescription: e.target.value }))}
                        placeholder="e.g., Consulting, Field Trades, Legal, Accounting"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Estimated Monthly Invoice Volume</Label>
                      <Select
                        value={form.estimatedMonthlyVolume || '$0–$10K'}
                        onValueChange={(v) =>
                          setForm((p) => ({ ...p, estimatedMonthlyVolume: v as HelcimVolumeTier }))
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="$0–$10K">$0–$10K / month</SelectItem>
                          <SelectItem value="$10K–$50K">$10K–$50K / month</SelectItem>
                          <SelectItem value="$50K+">$50K+ / month</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t">
                <p className="text-xs text-muted-foreground max-w-lg">
                  Submitting pre-fills your application with Helcim and generates your co-branded registration handoff link.
                </p>
                <Button type="submit" disabled={isSubmittingPrefill} className="h-11 px-6 font-bold">
                  {isSubmittingPrefill && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
                  Prepare &amp; Pre-Fill Helcim Application <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="border-muted shadow-sm">
          <CardHeader className="py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-primary" />
                <CardTitle className="text-base">
                  Already Approved or Have an Existing Helcim Account?
                </CardTitle>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs font-semibold"
                onClick={() => setShowManualTokenSection((prev) => !prev)}
              >
                {showManualTokenSection ? 'Hide Token Box' : '+ Paste Helcim API Token'}
              </Button>
            </div>
            <CardDescription className="text-xs">
              Paste your Helcim Merchant API Token to verify it against <code>GET https://api.helcim.com/v2/connection-test</code> and store it in restricted server-only storage.
            </CardDescription>
          </CardHeader>

          {showManualTokenSection && (
            <CardContent className="pt-0 pb-5 space-y-3 border-t pt-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div className="sm:col-span-2 space-y-1.5">
                  <Label htmlFor="hc-manual-token" className="text-xs">
                    Helcim Merchant API Token (Helcim → All Tools → Integrations → API Access)
                  </Label>
                  <Input
                    id="hc-manual-token"
                    type="password"
                    value={apiToken}
                    onChange={(e) => setApiToken(e.target.value)}
                    placeholder="Paste your Helcim API Token..."
                  />
                </div>
                <Button
                  type="button"
                  onClick={() => void handleVerifyToken()}
                  disabled={isVerifyingToken}
                  className="h-10 font-bold"
                >
                  {isVerifyingToken && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
                  <ShieldCheck className="mr-1.5 h-4 w-4" /> Verify &amp; Connect
                </Button>
              </div>
            </CardContent>
          )}
        </Card>

        <div className="pt-2 text-center">
          <a
            href="https://www.helcim.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary underline underline-offset-4 hover:text-primary/80 transition-colors"
          >
            Learn More about Helcim <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
