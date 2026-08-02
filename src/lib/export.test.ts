import { describe, expect, it } from 'vitest';
import { parseBackupData } from './export';

const validBackup = () => ({
  attachments: [{ createdAt: 1, id: 'attachment-1', mime: 'text/plain', name: 'notes.txt', size: 4 }],
  folders: [{ createdAt: 1, id: 'folder-1', name: 'Research', sort: 0, updatedAt: 1 }],
  messages: [
    { attachmentIds: ['attachment-1'], content: 'Question', createdAt: 1, id: 'message-1', role: 'user', sessionId: 'session-1', updatedAt: 1 },
    { content: 'Answer', createdAt: 2, id: 'message-2', parentId: 'message-1', role: 'assistant', sessionId: 'session-1', updatedAt: 2 },
  ],
  sessions: [{ createdAt: 1, favorite: false, folderId: 'folder-1', id: 'session-1', parentSessionId: undefined as string | undefined, pinned: false, title: 'Conversation', updatedAt: 2 }],
  settings: { experimentalModelMode: true, htmlModel: 'gpt-5.5', sourceModel: 'gpt-5.6-xhigh', veryComplexAnswer: true, fluentLanguages: ['English'], id: 'app', language: 'en-US', learningGoal: 'Learn history', learningInterests: ['History'], learningLanguages: ['Français'], model: 'gpt-5.5', onboardingCompleted: true, primaryLanguage: 'English', reasoningEffort: 'medium', sendMode: 'enter', theme: 'system', updatedAt: 1 },
});

describe('parseBackupData', () => {
  it('accepts a complete backup with valid references', () => {
    expect(parseBackupData(validBackup())).toEqual(validBackup());
  });


  it('accepts legacy settings without experimental model fields', () => {
    const backup = validBackup();
    const { experimentalModelMode: _experimentalModelMode, htmlModel: _htmlModel, sourceModel: _sourceModel, ...legacySettings } = backup.settings;
    backup.settings = legacySettings as typeof backup.settings;
    expect(parseBackupData(backup).settings).not.toHaveProperty('experimentalModelMode');
  });

  it('rejects records whose runtime shape does not match Melody data', () => {
    const backup = validBackup();
    backup.messages[0] = { ...backup.messages[0], role: 'tool' } as typeof backup.messages[number];
    expect(() => parseBackupData(backup)).toThrow();
  });

  it('rejects duplicate IDs before writing records', () => {
    const backup = validBackup();
    backup.sessions.push({ ...backup.sessions[0] });
    expect(() => parseBackupData(backup)).toThrow('Backup contains duplicate record IDs.');
  });

  it('rejects missing session, folder, message, and attachment references', () => {
    const cases = [
      () => { const backup = validBackup(); backup.sessions[0].folderId = 'missing'; return backup; },
      () => { const backup = validBackup(); backup.messages[0].sessionId = 'missing'; return backup; },
      () => { const backup = validBackup(); backup.messages[1].parentId = 'missing'; return backup; },
      () => { const backup = validBackup(); backup.messages[0].attachmentIds = ['missing']; return backup; },
    ];
    for (const makeBackup of cases) expect(() => parseBackupData(makeBackup())).toThrow(/references are invalid/);
  });

  it('rejects self-referential session and message records', () => {
    const sessionBackup = validBackup();
    sessionBackup.sessions[0].parentSessionId = 'session-1';
    expect(() => parseBackupData(sessionBackup)).toThrow('Backup session references are invalid.');

    const messageBackup = validBackup();
    messageBackup.messages[0].parentId = 'message-1';
    expect(() => parseBackupData(messageBackup)).toThrow('Backup message references are invalid.');
  });

  it('rejects longer parent cycles and cross-session message parents', () => {
    const sessionCycle = validBackup();
    sessionCycle.sessions.push({ ...sessionCycle.sessions[0], id: 'session-2', parentSessionId: 'session-1' });
    sessionCycle.sessions[0].parentSessionId = 'session-2';
    expect(() => parseBackupData(sessionCycle)).toThrow('Backup session references are invalid.');

    const crossSessionParent = validBackup();
    crossSessionParent.sessions.push({ ...crossSessionParent.sessions[0], id: 'session-2' });
    crossSessionParent.messages[1].sessionId = 'session-2';
    expect(() => parseBackupData(crossSessionParent)).toThrow('Backup message references are invalid.');
  });
});
