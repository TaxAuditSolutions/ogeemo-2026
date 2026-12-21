'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CreditCard,
  CheckCircle2,
  Clock,
  ArrowRight,
  KeyRound,
  LoaderCircle,
  ShieldCheck,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import { OgeemoInfoIcon as Info } from '@/components/icons/ogeemo-icons';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useToast } from '@/hooks/use-toast';
import {
  getHelcimIntegrationOverview,
  verifyAndSaveHelcimToken,
  type HelcimIntegrationOverview,
} from '@/app/actions/helcim-actions';

export function HelcimBankAccountsBanner() {
  const router = useRouter();
  const { toast } = useToast();

  const [overview, setOverview] = React.useState<HelcimIntegrationOverview | null>(null);
  const [isInfoOpen, setIsInfoOpen] = React.useState(false);
  const [showTokenInput, setShowTokenInput] = React.useState(false);
  const [apiToken, setApiToken] = React.useState('');
  const [isVerifying, setIsVerifying] = React.useState(false);

  const loadStatus = React.useCallback(async () => {
    try {
      const data = await getHelcimIntegrationOverview();
      setOverview(data);
    } catch {
      // Non-blocking on initial render
    }
  }, []);

  React.useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleVerifyToken = async () => {
    if (!apiToken.trim()) {
      toast({
        variant: 'destructive',
        title: 'API Token Required',
        description: 'Paste your Helcim Merchant API Token first.',
      });
      return;
    }
    setIsVerifying(true);
    try {
      const result = await verifyAndSaveHelcimToken(apiToken);
      toast({
        title: 'Helcim Connected',
        description: `Verified and saved Merchant API Token (${result.tokenMask}). Client invoices can now accept online payments.`,
      });
      setApiToken('');
      setShowTokenInput(false);
      setIsInfoOpen(false);
      await loadStatus();
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Verification Failed',
        description: error?.message || 'Could not verify token with Helcim.',
      });
    } finally {
      setIsVerifying(false);
    }
  };

  const status = overview?.status || 'NOT_CONNECTED';

  return (
    <>
      <Card className="border-primary/25 bg-gradient-to-r from-primary/5 via-background to-primary/5 shadow-sm">
        <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-primary/10 p-2.5 text-primary shrink-0 mt-0.5">
              <CreditCard className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-foreground">
                  Online Invoice Payments (Helcim)
                </h2>
                <button
                  type="button"
                  aria-label="Learn about Online Invoice Payments with Helcim"
                  onClick={() => {
                    setShowTokenInput(false);
                    setIsInfoOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary hover:bg-primary/20 transition"
                >
                  <Info className="h-3.5 w-3.5" />
                  How it works
                </button>
                {status === 'CONNECTED' && (
                  <Badge variant="outline" className="border-green-300 bg-green-50 text-green-800 text-[10px]">
                    <CheckCircle2 className="mr-1 h-3 w-3" /> Connected {overview?.tokenMask ? `(${overview.tokenMask})` : ''}
                  </Badge>
                )}
                {status === 'PENDING_REGISTRATION' && (
                  <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-900 text-[10px]">
                    <Clock className="mr-1 h-3 w-3" /> Registration In Progress
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground max-w-2xl">
                Let Clients pay your Ogeemo invoices online by Credit Card, Debit, or ACH/EFT bank transfer with $0 monthly fees and automatic BKS General Ledger settlement.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 text-xs font-semibold"
              onClick={() => {
                setShowTokenInput(false);
                setIsInfoOpen(true);
              }}
            >
              <Info className="mr-1.5 h-3.5 w-3.5 text-primary" /> About Helcim
            </Button>
            <Button asChild size="sm" className="h-9 text-xs font-semibold">
              <Link href="/accounting/integrations/helcim-setup">
                {status === 'CONNECTED'
                  ? 'Manage Helcim Settings'
                  : status === 'PENDING_REGISTRATION'
                    ? 'Continue Helcim Setup'
                    : 'Set Up Online Payments'}
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Sheet open={isInfoOpen} onOpenChange={setIsInfoOpen}>
        <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
          <SheetHeader className="space-y-2 border-b pb-4 text-left">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
              <Sparkles className="h-4 w-4" /> Ogeemo Digital Payment Rail
            </div>
            <SheetTitle className="text-xl font-bold text-foreground">
              Accept Online Invoice Payments with Helcim
            </SheetTitle>
            <SheetDescription className="text-xs text-muted-foreground">
              $0 monthly fees • CAD &amp; USD support • Automatic BKS General Ledger settlement
            </SheetDescription>
          </SheetHeader>

          <div className="py-5 space-y-5 text-sm leading-relaxed text-foreground">
            <section className="space-y-1.5">
              <h3 className="font-bold text-base text-primary">What is Helcim?</h3>
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                Helcim is a transparent North American payment processor (headquartered in Calgary, AB, supporting both CAD and USD) that acts as Ogeemo’s digital payment rail. Because Ogeemo’s built-in BKS General Ledger already handles your accounting, invoicing, and bookkeeping natively (with no QuickBooks or Xero needed), Helcim simply lets your Clients pay your Ogeemo invoices online via Credit Card, Debit, or ACH/EFT bank transfer.
              </p>
            </section>

            <section className="space-y-2.5">
              <h3 className="font-bold text-base text-primary">Why Connect Helcim to Ogeemo?</h3>
              <ul className="space-y-2.5 text-xs sm:text-sm text-muted-foreground">
                <li className="rounded-lg border bg-muted/20 p-3">
                  <strong className="text-foreground">$0 Monthly Fees &amp; No Contracts:</strong> You pay $0 to keep your Helcim account active and $0 extra to Ogeemo—you only pay standard processing fees when a Client pays an invoice.
                </li>
                <li className="rounded-lg border bg-muted/20 p-3">
                  <strong className="text-foreground">Transparent Interchange-Plus Pricing:</strong> Unlike flat-rate processors that charge high fixed rates on every card, Helcim passes through the wholesale card network rate plus a small published margin (typically around <strong>Interchange + 0.50% + 25¢</strong> for online/keyed cards, and <strong>0.5% + 25¢ capped at $6</strong> for ACH bank transfers—verify current published rates at signup).
                </li>
                <li className="rounded-lg border bg-muted/20 p-3">
                  <strong className="text-foreground">Automatic Volume Discounts:</strong> As your monthly processing volume grows, Helcim automatically lowers your margin tier without requiring you to negotiate.
                </li>
                <li className="rounded-lg border bg-muted/20 p-3">
                  <strong className="text-foreground">One-Click &quot;Pay Now&quot; on Client Invoices:</strong> Embeds a secure <code>HelcimPay.js</code> checkout modal directly on your Ogeemo invoices so Clients can pay from their phone or computer without leaving your invoice link.
                </li>
                <li className="rounded-lg border bg-muted/20 p-3">
                  <strong className="text-foreground">Automatic BKS Ledger Settlement:</strong> When a Client pays via Helcim, Ogeemo automatically marks the invoice Paid and posts the settlement entry to your BKS General Ledger—with minimal manual entry and no third-party accounting sync required.
                </li>
                <li className="rounded-lg border bg-muted/20 p-3">
                  <strong className="text-foreground">Direct Deposits to Your Bank:</strong> Funds settle directly into your existing business bank account, which you can verify anytime in Ogeemo using our free CSV bank reconciliation tool.
                </li>
              </ul>
            </section>

            {showTokenInput && (
              <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-primary">
                  <KeyRound className="h-4 w-4" /> Connect Your Existing Helcim Account
                </div>
                <p className="text-xs text-muted-foreground">
                  Paste your Helcim Merchant API Token (found in Helcim under <strong>All Tools → Integrations → API Access</strong>). Ogeemo will verify it against <code>GET https://api.helcim.com/v2/connection-test</code> and store it in restricted server-side storage.
                </p>
                <div className="space-y-1.5">
                  <Label htmlFor="drawer-helcim-token" className="text-xs">Helcim Merchant API Token</Label>
                  <Input
                    id="drawer-helcim-token"
                    type="password"
                    value={apiToken}
                    onChange={(e) => setApiToken(e.target.value)}
                    placeholder="Paste your Helcim API token..."
                    className="bg-background"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setShowTokenInput(false)}>
                    Cancel
                  </Button>
                  <Button type="button" size="sm" onClick={() => void handleVerifyToken()} disabled={isVerifying}>
                    {isVerifying && <LoaderCircle className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                    <ShieldCheck className="mr-1.5 h-3.5 w-3.5" /> Verify &amp; Connect
                  </Button>
                </div>
              </div>
            )}

            <div className="pt-3 border-t space-y-3">
              <Button
                type="button"
                className="w-full h-11 font-bold"
                onClick={() => {
                  setIsInfoOpen(false);
                  router.push('/accounting/integrations/helcim-setup');
                }}
              >
                Start Helcim Sign-Up <ArrowRight className="ml-2 h-4 w-4" />
              </Button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setShowTokenInput((prev) => !prev)}
                  className="text-xs font-semibold text-primary underline underline-offset-4 hover:text-primary/80"
                >
                  I already have a Helcim account
                </button>
              </div>

              <div className="pt-2 border-t text-center">
                <a
                  href="https://www.helcim.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-primary underline underline-offset-4 transition-colors"
                >
                  Learn More about Helcim <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
