'use client';

import * as React from 'react';
import { CreditCard, LoaderCircle, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import {
  getHelcimIntegrationOverview,
  initializeClientInvoiceHelcimCheckout,
} from '@/app/actions/helcim-actions';
import { formatCurrency } from '@/lib/utils';

declare global {
  interface Window {
    appendHelcimPayIframe?: (checkoutToken: string, allowExit?: boolean) => void;
    removeHelcimPayIframe?: () => void;
  }
}

export interface HelcimPayButtonProps {
  invoiceId?: string;
  invoiceNumber: string;
  clientName: string;
  amountDue: number;
  currency?: 'CAD' | 'USD';
  onPaidSuccess?: () => void;
}

export function HelcimPayButton({
  invoiceId,
  invoiceNumber,
  clientName,
  amountDue,
  currency = 'CAD',
  onPaidSuccess,
}: HelcimPayButtonProps) {
  const { toast } = useToast();
  const [isConnected, setIsConnected] = React.useState(false);
  const [isChecking, setIsChecking] = React.useState(true);
  const [isInitializing, setIsInitializing] = React.useState(false);
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [checkoutToken, setCheckoutToken] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    getHelcimIntegrationOverview()
      .then((res) => {
        if (!cancelled) setIsConnected(res.status === 'CONNECTED');
      })
      .catch(() => {
        if (!cancelled) setIsConnected(false);
      })
      .finally(() => {
        if (!cancelled) setIsChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    if (!checkoutToken) return;
    const handleMessage = (event: MessageEvent) => {
      const eventKey = `helcim-pay-js-${checkoutToken}`;
      if (event.data?.eventName === eventKey) {
        if (event.data?.eventStatus === 'SUCCESS') {
          toast({
            title: 'Client Invoice Payment Approved',
            description: `Online payment for Invoice #${invoiceNumber} was approved and is settling to your BKS General Ledger.`,
          });
          setIsModalOpen(false);
          onPaidSuccess?.();
        } else if (event.data?.eventStatus === 'ABORTED') {
          setIsModalOpen(false);
        }
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [checkoutToken, invoiceNumber, onPaidSuccess, toast]);

  if (isChecking || !isConnected || amountDue <= 0) {
    return null;
  }

  const handleOpenPayModal = async () => {
    if (!invoiceId) {
      setIsModalOpen(true);
      return;
    }
    setIsInitializing(true);
    try {
      const session = await initializeClientInvoiceHelcimCheckout({
        invoiceId,
        currency,
      });
      setCheckoutToken(session.checkoutToken);

      if (typeof window !== 'undefined' && typeof window.appendHelcimPayIframe === 'function') {
        window.appendHelcimPayIframe(session.checkoutToken, true);
      } else {
        setIsModalOpen(true);
      }
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Could Not Start Online Payment',
        description: error?.message || 'Verify your Helcim connection in Bank & Credit Card Accounts.',
      });
    } finally {
      setIsInitializing(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        onClick={() => void handleOpenPayModal()}
        disabled={isInitializing}
        className="font-bold shadow-sm"
      >
        {isInitializing ? (
          <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <CreditCard className="mr-2 h-4 w-4" />
        )}
        Pay Now ({formatCurrency(amountDue)})
      </Button>

      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              Pay Invoice #{invoiceNumber} Online
            </DialogTitle>
            <DialogDescription>
              Client: <strong>{clientName}</strong> • Amount Due: <strong>{formatCurrency(amountDue)} {currency}</strong>
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-xl border bg-muted/20 p-4 text-xs text-muted-foreground space-y-2">
            <p>
              Secure Credit Card, Debit, and ACH/EFT bank payment powered by <strong>HelcimPay.js</strong>.
            </p>
            {checkoutToken ? (
              <p className="font-mono text-[11px] text-foreground">
                Checkout Session Ready: {checkoutToken.slice(0, 12)}…
              </p>
            ) : (
              <p>
                Save this Client Invoice first to launch a live <code>HelcimPay.js</code> checkout token for {clientName}.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsModalOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
