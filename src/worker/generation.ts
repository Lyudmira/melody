import { hostname } from 'node:os';
import { closeDatabasePool, postgresPool } from '@/lib/server/db';
import { GenerationPipeline, CancelledError } from '@/lib/server/generation/pipeline';
import { GatewayGenerationProvider, ProviderError } from '@/lib/server/generation/provider';
import { GenerationRepository, LeaseLostError } from '@/lib/server/generation/repository';
import type { Lease } from '@/lib/server/generation/types';

const leaseMs = Number(process.env.GENERATION_LEASE_MS ?? 30_000);
const pollMs = Number(process.env.GENERATION_POLL_MS ?? 500);
const workerId = `${hostname()}:${process.pid}`;
const repository = new GenerationRepository(postgresPool);
const pipeline = new GenerationPipeline(postgresPool, repository, new GatewayGenerationProvider(), {
  checkpointBytes: Number(process.env.GENERATION_CHECKPOINT_BYTES ?? 4096),
  checkpointMs: Number(process.env.GENERATION_CHECKPOINT_MS ?? 500),
});
let stopping = false;
process.on('SIGTERM', () => { stopping = true; });
process.on('SIGINT', () => { stopping = true; });
const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve) => {
  if (signal?.aborted) return resolve();
  const timer = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(timer); resolve(); }, { once: true });
});

export async function heartbeatLease(
  lease: Lease,
  renew: () => Promise<void>,
  intervalMs: number,
  stopSignal: AbortSignal,
  pipelineController: AbortController,
) {
  while (!stopSignal.aborted) {
    await sleep(intervalMs, stopSignal);
    if (stopSignal.aborted) break;
    try {
      await renew();
    } catch (error) {
      pipelineController.abort(error);
      break;
    }
  }
}

async function processLease(lease: Lease) {
  const pipelineController = new AbortController();
  const heartbeatController = new AbortController();
  const heartbeat = heartbeatLease(
    lease,
    () => repository.renew(lease, leaseMs),
    Math.max(1000, Math.floor(leaseMs / 3)),
    heartbeatController.signal,
    pipelineController,
  );
  let pipelineError: unknown;
  try {
    await pipeline.run(lease, pipelineController.signal);
  } catch (error) {
    pipelineError = error;
  } finally {
    heartbeatController.abort();
    await heartbeat;
  }

  if (pipelineError === undefined) return;
  if (pipelineError instanceof LeaseLostError) return;
  if (pipelineController.signal.aborted) {
    try {
      await pipeline.terminate(lease, new CancelledError());
    } catch (terminationError) {
      if (!(terminationError instanceof LeaseLostError)) throw terminationError;
    }
    return;
  }
  if (pipelineError instanceof ProviderError && pipelineError.retryable && lease.attempt < lease.maxAttempts) {
    await repository.retry(lease, pipelineError, Math.min(30_000, 1000 * 2 ** (lease.attempt - 1)));
    return;
  }
  await pipeline.terminate(lease, pipelineError instanceof DOMException && pipelineError.name === 'AbortError' ? new CancelledError() : pipelineError);
}

async function main() {
  while (!stopping) {
    const lease = await repository.claim(workerId, leaseMs);
    if (!lease) {
      await sleep(pollMs);
      continue;
    }
    await processLease(lease);
  }
  await closeDatabasePool();
}

main().catch(async (error) => {
  console.error('Generation worker failed', error);
  await closeDatabasePool();
  process.exitCode = 1;
});
