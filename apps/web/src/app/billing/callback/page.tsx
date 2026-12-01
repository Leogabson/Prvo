'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, AlertOctagon } from 'lucide-react';
import { useAuth, ProtectedRoute } from '@/lib/auth-context';
import { apiFetch } from '@/lib/api-client';
import { Navbar } from '@/components/navbar';
import { Button } from '@/components/ui/button';

function BillingCallbackContent() {
  const searchParams = useSearchParams();
  const reference = searchParams.get('reference') || searchParams.get('trxref') || '';
  const { refreshMe } = useAuth();

  const [status, setStatus] = React.useState<'verifying' | 'success' | 'failed'>('verifying');
  const [message, setMessage] = React.useState('Verifying your Paystack payment...');

  React.useEffect(() => {
    if (!reference) {
      setStatus('failed');
      setMessage('Missing payment reference.');
      return;
    }

    let active = true;
    (async () => {
      try {
        const res = await apiFetch<{ status: string; plan: string }>(
          `/billing/verify/${encodeURIComponent(reference)}`,
        );
        if (!active) return;

        if (res.status === 'success') {
          await refreshMe();
          setStatus('success');
          setMessage('Your account has been upgraded to Prvo Pro.');
        } else {
          setStatus('failed');
          setMessage(`Payment status: ${res.status}. No upgrade was applied.`);
        }
      } catch (err: unknown) {
        if (!active) return;
        setStatus('failed');
        setMessage(err instanceof Error ? err.message : 'Could not verify payment.');
      }
    })();

    return () => {
      active = false;
    };
  }, [reference, refreshMe]);

  return (
    <div className="max-w-md mx-auto py-16 px-4">
      <div className="border border-stone-border rounded-md bg-paper p-8 text-center space-y-4">
        {status === 'verifying' ? (
          <>
            <h1 className="font-serif text-xl font-bold text-ink">Confirming Payment</h1>
            <p className="text-sm text-ink-muted">{message}</p>
          </>
        ) : status === 'success' ? (
          <>
            <CheckCircle2 className="h-9 w-9 text-verdigris mx-auto" />
            <h1 className="font-serif text-2xl font-bold text-ink">Welcome to Prvo Pro</h1>
            <p className="text-sm text-ink-muted">{message}</p>
            <div className="pt-2 flex flex-col sm:flex-row gap-2 justify-center">
              <Link href="/dashboard">
                <Button variant="primary" className="bg-vermilion hover:bg-vermilion/90">
                  Go to Dashboard
                </Button>
              </Link>
              <Link href="/settings">
                <Button variant="outline">View Billing</Button>
              </Link>
            </div>
          </>
        ) : (
          <>
            <AlertOctagon className="h-9 w-9 text-verdict-brick mx-auto" />
            <h1 className="font-serif text-xl font-bold text-ink">Payment Not Confirmed</h1>
            <p className="text-sm text-ink-muted">{message}</p>
            <div className="pt-2 flex justify-center">
              <Link href="/settings">
                <Button variant="outline">Back to Settings</Button>
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function BillingCallbackPage() {
  return (
    <ProtectedRoute>
      <div className="min-h-screen flex flex-col bg-paper">
        <Navbar />
        <main className="flex-1">
          <React.Suspense
            fallback={<div className="py-16 text-center text-sm text-ink-muted">Loading...</div>}
          >
            <BillingCallbackContent />
          </React.Suspense>
        </main>
      </div>
    </ProtectedRoute>
  );
}
