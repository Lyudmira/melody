'use client';

import { useEffect, useState } from 'react';

interface BillingOverview {
  billingConfigured: boolean;
  giftedPoints: number;
  giftedPointsExpireAt: number | null;
  generationPoints: { freePointsRemaining: number; balancePoints: number; totalPoints: number };
  dailyFreePoints: number;
  rates: { inputPer1kTokens: number; outputPer1kTokens: number };
  packages: Array<{ id: 'starter' | 'popular' | 'premium'; points: number }>;
  purchasedPoints: number;
  totalPoints: number;
}

interface ApiError { error?: { message?: string } | string }

const errorMessage = (payload: ApiError, fallback: string) => typeof payload.error === 'string' ? payload.error : payload.error?.message ?? fallback;

export default function BillingPanel({ isMember, onReturn }: { isMember: boolean; onReturn?: () => void }) {
  const [overview, setOverview] = useState<BillingOverview | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const billingResult = new URLSearchParams(window.location.search).get('billing');
    if (billingResult) {
      window.history.replaceState({}, '', window.location.pathname + window.location.hash);
      onReturn?.();
    }
    let active = true;
    void fetch('/api/v1/billing/points', { cache: 'no-store' })
      .then(async (response) => {
        const payload = await response.json() as BillingOverview & ApiError;
        if (!response.ok) throw new Error(errorMessage(payload, 'Unable to load billing details.'));
        if (active) setOverview(payload);
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : String(cause)); });
    return () => { active = false; };
  }, [onReturn]);

  const openSession = async (path: string, body?: unknown, key = path) => {
    setBusy(key);
    setError('');
    try {
      const response = await fetch(path, {
        body: body === undefined ? undefined : JSON.stringify(body),
        headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
        method: 'POST',
      });
      const payload = await response.json() as { url?: string } & ApiError;
      if (!response.ok || !payload.url) throw new Error(errorMessage(payload, 'Unable to open Stripe billing.'));
      window.location.assign(payload.url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setBusy('');
    }
  };

  if (!overview && !error) return <div className="billingPanel"><small>Loading billing details…</small></div>;
  if (!overview) return <div className="billingPanel"><small className="error">{error}</small></div>;

  return <div className="billingPanel">
    <div className="billingBalance">
      <strong>{overview.generationPoints.totalPoints.toLocaleString()} available generation points</strong>
      <small>{overview.generationPoints.freePointsRemaining.toLocaleString()} free today · {overview.totalPoints.toLocaleString()} account balance</small>
      <small>{overview.giftedPoints.toLocaleString()} gifted · {overview.purchasedPoints.toLocaleString()} purchased</small>
      {overview.giftedPointsExpireAt&&<small>Gifted points expire {new Date(overview.giftedPointsExpireAt).toLocaleString()}.</small>}
      <small>Usage: {overview.rates.inputPer1kTokens} points / 1K input tokens · {overview.rates.outputPer1kTokens} points / 1K output tokens</small>
    </div>
    {overview.billingConfigured?<>
      <div className="billingActions">
        {!isMember&&<button className="button primary" disabled={!!busy} onClick={()=>void openSession('/api/v1/billing/checkout',{kind:'subscription'},'subscription')} type="button">{busy==='subscription'?'Opening…':'Subscribe to Ultra'}</button>}
        {isMember&&<button className="button" disabled={!!busy} onClick={()=>void openSession('/api/v1/billing/portal',undefined,'portal')} type="button">{busy==='portal'?'Opening…':'Manage subscription'}</button>}
      </div>
      <small>One-time point packages</small>
      <div className="billingPackages">{overview.packages.map((item)=><button className="button" disabled={!!busy} key={item.id} onClick={()=>void openSession('/api/v1/billing/checkout',{kind:'points',packageId:item.id},item.id)} type="button">{busy===item.id?'Opening…':item.points.toLocaleString()}</button>)}</div>
    </>:<small>Stripe billing is not configured for this deployment.</small>}
    {error&&<small className="error">{error}</small>}
  </div>;
}
