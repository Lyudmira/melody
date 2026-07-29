import 'server-only';
import Stripe from 'stripe';
import { getBillingConfig } from './config';

// A single lazily-instantiated Stripe client. Instantiation is deferred (not module-scope) so
// that importing anything from the billing layer does not throw in deployments that leave Stripe
// unconfigured; the client is only built when a billing route actually runs. apiVersion is
// pinned to the SDK's bundled version so upgrades are a deliberate, reviewable change rather than
// silently following whatever the account default is.
let client: Stripe | null = null;
export const getStripe = (): Stripe => {
  if (!client) client = new Stripe(getBillingConfig().secretKey, { apiVersion: Stripe.API_VERSION as Stripe.LatestApiVersion });
  return client;
};

// Test seam: lets unit tests inject a fake Stripe without real network or keys.
export const setStripeForTesting = (fake: Stripe | null) => { client = fake; };
