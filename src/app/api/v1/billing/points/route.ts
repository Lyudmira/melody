import { apiJson, withV1Auth } from '@/lib/server/workspace/api';
import { isBillingConfigured, POINTS_PACKAGES, type PointsPackageId } from '@/lib/server/billing/config';
import { getPointsBalance } from '@/lib/server/billing/points';
import { availableGenerationPoints, DAILY_FREE_POINTS, INPUT_POINTS_PER_1K_TOKENS, OUTPUT_POINTS_PER_1K_TOKENS } from '@/lib/server/billing/metering';
import { postgresPool } from '@/lib/server/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const packages = (Object.entries(POINTS_PACKAGES) as Array<[PointsPackageId, { points: number }]>).map(([id, value]) => ({ id, points: value.points }));

export const GET = withV1Auth(async (request, requestId) => apiJson(requestId, {
  ...await getPointsBalance(request.auth.user.id),
  generationPoints: await availableGenerationPoints(request.auth.user.id, postgresPool),
  dailyFreePoints: DAILY_FREE_POINTS,
  rates: { inputPer1kTokens: INPUT_POINTS_PER_1K_TOKENS, outputPer1kTokens: OUTPUT_POINTS_PER_1K_TOKENS },
  billingConfigured: isBillingConfigured(),
  packages,
}));
