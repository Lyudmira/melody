import 'server-only';

import { getUsageStatus, type UsageStatus } from '@/lib/usage';
import { WorkspaceRepository } from './repository';

export class WorkspaceService {
  constructor(
    private readonly repository = new WorkspaceRepository(),
    private readonly usageStatus: (identity: { accountKey: string; isAdmin: boolean }) => Promise<UsageStatus> = getUsageStatus,
  ) {}
  async bootstrap(identity: { accountKey: string; isAdmin: boolean }) {
    const [user, settings, folders, sessions, usage] = await Promise.all([
      this.repository.getUser(identity.accountKey), this.repository.getOrCreateSettings(identity.accountKey),
      this.repository.listFolders(identity.accountKey), this.repository.listSessions(identity.accountKey, { limit: 30 }),
      this.usageStatus(identity),
    ]);
    return { activeGenerations: [], apiVersion: '1.0.0', folders, sessions: sessions.items, sessionsNextCursor: sessions.nextCursor, settings, usage, user };
  }
  patchUserSettings(userId: string, version: number, settings: Record<string, unknown>) { return this.repository.patchSettings(userId, version, settings); }
  patchAdminPrompts(userId: string, version: number, prompts: Record<string, unknown>) { return this.repository.patchSettings(userId, version, prompts); }
}
