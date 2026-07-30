import { deploymentPreflight } from '@/lib/server/deployment/preflight';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const report = await deploymentPreflight();
  return Response.json(report, { headers: { 'Cache-Control': 'no-store' }, status: report.ok ? 200 : 503 });
}
