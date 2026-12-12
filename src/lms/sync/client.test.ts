/**
 * The content-script sync client (src/lms/sync/client) against fakes: the
 * engine and the message channel. The case that broke the real extension:
 * the background never answers the final message, and the tab must still
 * accept the next sync instead of refusing it forever.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Listener = (raw: unknown) => Promise<unknown> | undefined;
let listener: Listener | undefined;
let sendMessage: ReturnType<typeof vi.fn>;

vi.mock('wxt/browser', () => ({
  browser: {
    runtime: {
      sendMessage: (raw: unknown) => sendMessage(raw),
      onMessage: {
        addListener: (next: Listener) => {
          listener = next;
        },
      },
    },
    storage: {
      local: { get: async () => ({}) },
      onChanged: { addListener: () => undefined, removeListener: () => undefined },
    },
  },
}));

const runSync = vi.fn();
vi.mock('./engine', () => ({ runSync: (options: unknown) => runSync(options) }));
vi.mock('./lectures', () => ({ runLectures: vi.fn() }));
vi.mock('./debug-capture', () => ({ exportDebugCapture: vi.fn() }));
vi.mock('./fetcher', () => ({ SignInRequiredError: class extends Error {} }));

const { SYNC_RUN, SYNC_PING } = await import('@/core/sync/protocol');

const ctx = { onInvalidated: () => undefined } as unknown as import('wxt/utils/content-script-context').ContentScriptContext;
const finished = { outcome: 'done', finishedAt: '2026-12-12T10:00:00.000Z', courses: [], message: undefined };
const runCommand = { type: SYNC_RUN, runId: 'run-1', delayMs: 350, maxAnnouncementBodies: 10 };

describe('content-script sync client', () => {
  beforeEach(async () => {
    listener = undefined;
    runSync.mockReset();
    // The background answers nothing at all.
    sendMessage = vi.fn(() => new Promise<never>(() => undefined));
    vi.stubGlobal('location', { pathname: '/Home.aspx' });
    // A fresh module per test: the client initialises itself only once.
    vi.resetModules();
    const { initSyncClient } = await import('./client');
    initSyncClient(ctx);
  });

  it('accepts a new sync after a run whose final message was never answered', async () => {
    runSync.mockResolvedValue(finished);
    await expect(listener!(runCommand)).resolves.toMatchObject({ accepted: true });
    await vi.waitFor(() => expect(listener!({ type: SYNC_PING })).resolves.toMatchObject({ running: false }));

    runSync.mockResolvedValue(finished);
    await expect(listener!(runCommand)).resolves.toMatchObject({ accepted: true });
    expect(runSync).toHaveBeenCalledTimes(2);
  });

  it('refuses a second run and answers the ping while one is live', async () => {
    runSync.mockImplementation(() => new Promise<never>(() => undefined));
    await expect(listener!(runCommand)).resolves.toMatchObject({ accepted: true });

    const reply = (await listener!(runCommand)) as { accepted: boolean; reason?: string };
    expect(reply).toMatchObject({ accepted: false });
    expect(reply.reason).toMatch(/already running/);
    await expect(listener!({ type: SYNC_PING })).resolves.toMatchObject({ running: true });
  });

  it('reports a run that throws as an error instead of leaving the tab busy', async () => {
    runSync.mockRejectedValue(new Error('boom'));
    await expect(listener!(runCommand)).resolves.toMatchObject({ accepted: true });
    await vi.waitFor(() => expect(listener!({ type: SYNC_PING })).resolves.toMatchObject({ running: false }));
    const sent = sendMessage.mock.calls.map((call) => call[0] as { type: string; outcome?: string });
    expect(sent.at(-1)).toMatchObject({ type: 'vlp/sync-finished', outcome: 'error' });
  });
});
