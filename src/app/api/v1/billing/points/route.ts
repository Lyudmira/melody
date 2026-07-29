import { apiJson, withV1Auth } from '@/lib/server/workspace/api';
import { isBillingConfigured, POINTS_PACKAGES, type PointsPackageId } from '@/lib/server/billing/config';
import { getPointsBalance } from '@/lib/server/billing/points';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const packages = (Object.entries(POINTS_PACKAGES) as Array<[PointsPackageId, { points: number }]>).map(([id, value]) => ({ id, points: value.points }));

export const GET = withV1Auth(async (request, requestId) => apiJson(requestId, {
  ...await getPointsBalance(request.auth.user.id),
  billingConfigured: isBillingConfigured(),
  packages,
}));
