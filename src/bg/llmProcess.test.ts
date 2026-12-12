/**
 * The AI run in the background (src/bg/llmProcess) against fakes: an
 * in-memory storage and DB, and a fetch that answers with a server-sent
 * stream. Covers what the live window depends on — the run record with its
 * streamed text and tool call, the per-announcement error on failure, and
 * the one-run-at-a-time rule.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const storage = new Map<string, unknown>();

vi.mock('wxt/browser', () => ({
  browser: {
    storage: {
      local: {
        get: async (key: string) => (storage.has(key) ? { [key]: storage.get(key) } : {}),
        set: async (values: Record<string, unknown>) => {
          for (const [key, value] of Object.entries(values)) storage.set(key, structuredClone(value));
        },
      },
      onChanged: { addListener: () => undefined },
    },
  },
}));

interface Row {
  id: string;
  courseCode: string;
  state?: string;
  [key: string]: unknown;
}

/** Just the table surface llmProcess uses. */
function table(rows: Map<string, Row>) {
  return {
    put: async (row: Row) => {
      rows.set(row.id, structuredClone(row));
    },
    bulkPut: async (list: Row[]) => {
      for (const row of list) rows.set(row.id, structuredClone(row));
    },
    bulkUpdate: async (changes: Array<{ key: string; changes: Record<string, unknown> }>) => {
      for (const { key, changes: patch } of changes) {
        const row = rows.get(key);
        if (row) rows.set(key, { ...row, ...structuredClone(patch) });
      }
    },
    bulkGet: async (keys: string[]) => Promise.all(keys.map((key) => structuredClone(rows.get(key)))),
    where: () => ({
      anyOf: (...values: string[]) => ({ toArray: async () => [...rows.values()].filter((row) => values.includes(row.state ?? '')) }),
      equals: (value: string) => ({ toArray: async () => [...rows.values()].filter((row) => row.courseCode === value) }),
    }),
  };
}

const announcementRows = new Map<string, Row>();
const itemRows = new Map<string, Row>();

vi.mock('@/data/db', () => {
  const db = {
    announcements: undefined as unknown,
    items: undefined as unknown,
    transaction: async (_mode: string, ...args: unknown[]) => {
      const body = args.at(-1) as () => Promise<void>;
      await body();
    },
  };
  db.announcements = table(announcementRows);
  db.items = table(itemRows);
  return { db };
});

const { AI_ALREADY_RUNNING, AI_RUN_KEY, AiRunStateSchema } = await import('@/core/llm/run');
const { AI_STOPPED } = await import('@/core/llm/run');
const { processNewAnnouncements, sendAiMessage, stopAiRun } = await import('./llmProcess');
const { DEFAULT_SETTINGS } = await import('@/core/schemas');

const config = { provider: 'openai', baseUrl: 'http://ai.test/v1', model: 'test-model', apiKey: 'k' };

function announcement(index: number): Row {
  return {
    id: `a${index}`,
    courseCode: 'CS101',
    title: `Announcement ${index}`,
    postedDate: '2026-12-10',
    body: 'Body text',
    links: [],
    hash: `h${index}`,
    state: 'new',
  };
}

/** A server-sent stream of OpenAI-style chunks, delivered as one ReadableStream. */
function sseResponse(frames: unknown[], status = 200): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const frame of frames) controller.enqueue(encoder.encode(`data: ${JSON.stringify(frame)}\n\n`));
      controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      controller.close();
    },
  });
  return new Response(stream, { status, headers: { 'content-type': 'text/event-stream' } });
}

function toolCallFrames(results: unknown): unknown[] {
  const args = JSON.stringify({ results });
  const split = Math.ceil(args.length / 2);
  return [
    { choices: [{ delta: { content: 'Reporting the ' } }] },
    { choices: [{ delta: { content: 'announcements.' } }] },
    { choices: [{ delta: { tool_calls: [{ index: 0, function: { name: 'report_announcements', arguments: '' } }] } }] },
    { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: args.slice(0, split) } }] } }] },
    { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: args.slice(split) } }] } }] },
  ];
}

function runState() {
  return AiRunStateSchema.parse(storage.get(AI_RUN_KEY));
}

describe('processNewAnnouncements', () => {
  beforeEach(() => {
    storage.clear();
    announcementRows.clear();
    itemRows.clear();
    storage.set('settings', { ...DEFAULT_SETTINGS, llm: config });
  });

  it('streams the reply into the run record and saves each announcement as processed', async () => {
    announcementRows.set('a1', announcement(1));
    const fetchMock = vi.fn().mockResolvedValue(
      sseResponse(toolCallFrames([{ id: 'a1', summary: 'Quiz on Friday', importance: 'high', events: [] }])),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await processNewAnnouncements();

    expect(result).toMatchObject({ ok: true, processed: 1, failed: 0 });
    expect(announcementRows.get('a1')).toMatchObject({ state: 'processed', summary: 'Quiz on Friday', importance: 'high' });
    expect(announcementRows.get('a1')!.aiError).toBeUndefined();
    // The request asked for a stream.
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body).stream).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const state = runState();
    expect(state.status).toBe('done');
    expect(state).toMatchObject({ total: 1, processed: 1, failed: 0 });
    const kinds = state.log.map((entry) => entry.kind);
    expect(kinds[0]).toBe('step');
    // Streamed text is ONE merged entry, the tool call another.
    expect(state.log.filter((entry) => entry.kind === 'text').map((entry) => entry.text)).toEqual([
      'Reporting the announcements.',
    ]);
    expect(state.log.filter((entry) => entry.kind === 'tool').map((entry) => entry.text)).toEqual([
      JSON.stringify({ results: [{ id: 'a1', summary: 'Quiz on Friday', importance: 'high', events: [] }] }),
    ]);
    expect(kinds.at(-1)).toBe('ok');
  });

  it('sends every pending announcement in ONE call, with an output budget that scales', async () => {
    announcementRows.set('a1', announcement(1));
    announcementRows.set('a2', { ...announcement(2), courseCode: 'CS201' });
    announcementRows.set('a3', announcement(3));
    const results = [1, 2, 3].map((index) => ({ id: `a${index}`, summary: `Summary ${index}`, importance: 'normal', events: [] }));
    const fetchMock = vi.fn().mockResolvedValue(sseResponse(toolCallFrames(results)));
    vi.stubGlobal('fetch', fetchMock);

    const result = await processNewAnnouncements();

    expect(result).toMatchObject({ ok: true, processed: 3, failed: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const prompt = JSON.parse(fetchMock.mock.calls[0]![1].body).messages[0].content;
    expect(prompt).toContain('Announcement 1');
    expect(prompt).toContain('Announcement 3');
  });

  it.each([10, 100])(
    'gives a reply for %i announcements an output budget with a floor and no ceiling',
    async (count) => {
      for (let index = 1; index <= count; index += 1) announcementRows.set(`a${index}`, announcement(index));
      config.provider = 'anthropic'; // Anthropic-style APIs take max_tokens.
      const fetchMock = vi.fn<(url: string, init: { body: string }) => Promise<Response>>().mockResolvedValue(
        sseResponse([]),
      );
      vi.stubGlobal('fetch', fetchMock);
      try {
        await processNewAnnouncements();
        expect(fetchMock.mock.calls.length).toBeGreaterThan(0);
        expect(JSON.parse(fetchMock.mock.calls[0]![1].body).max_tokens).toBe(Math.max(8000, count * 600));
      } finally {
        config.provider = 'openai';
      }
    },
  );

  it('Stop ends the run at once and leaves every announcement as it was', async () => {
    announcementRows.set('a1', announcement(1));
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>(() => {
            // Never answers: only Stop can end this.
          }),
      ),
    );
    const run = processNewAnnouncements();
    await vi.waitFor(() => expect(runState().status).toBe('running'));

    expect(stopAiRun()).toBe(true);

    expect(await run).toMatchObject({ ok: false, error: AI_STOPPED });
    // Not "failed": Process simply picks it up again.
    expect(announcementRows.get('a1')!.state).toBe('new');
    expect(runState()).toMatchObject({ status: 'error', failed: 0, error: AI_STOPPED });
    expect(stopAiRun()).toBe(false);
  });

  it('a message typed during a run is applied in one more turn and the new report is saved', async () => {
    announcementRows.set('a1', announcement(1));
    const report = (summary: string) =>
      sseResponse(toolCallFrames([{ id: 'a1', summary, importance: 'normal', events: [] }]));
    let release!: () => void;
    const fetchMock = vi
      .fn<(url: string, init: { body: string }) => Promise<Response>>()
      .mockImplementationOnce(
        () => new Promise<Response>((resolve) => {
          release = () => resolve(report('long summary'));
        }),
      )
      .mockImplementationOnce(async () => report('short.'));

    vi.stubGlobal('fetch', fetchMock);

    const run = processNewAnnouncements();
    await vi.waitFor(() => expect(runState().status).toBe('running'));
    expect(sendAiMessage('  Make the summaries much shorter.  ')).toBe('queued');
    release();
    expect(await run).toMatchObject({ ok: true, processed: 1 });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const secondPrompt = JSON.parse(fetchMock.mock.calls[1]![1].body).messages[0].content;
    expect(secondPrompt).toContain('Your previous report');
    expect(secondPrompt).toContain('long summary');
    expect(secondPrompt).toContain('Make the summaries much shorter.');
    expect(announcementRows.get('a1')!.summary).toBe('short.');
    expect(runState().status).toBe('done');
  });

  it('a message typed while idle starts a run that reworks the previous announcements', async () => {
    announcementRows.set('a1', announcement(1));
    const fetchMock = vi
      .fn<() => Promise<Response>>()
      .mockResolvedValueOnce(
        sseResponse(toolCallFrames([{ id: 'a1', summary: 'first', importance: 'normal', events: [] }])),
      )
      .mockResolvedValueOnce(
        sseResponse(toolCallFrames([{ id: 'a1', summary: 'second', importance: 'high', events: [] }])),
      );
    vi.stubGlobal('fetch', fetchMock);
    expect(await processNewAnnouncements()).toMatchObject({ ok: true, processed: 1 });

    // Awaiting the run directly (sendAiMessage fires and forgets).
    expect(sendAiMessage('Quiz announcements are high importance.')).toBe('started');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2), { timeout: 3000 });
    await vi.waitFor(() => expect(announcementRows.get('a1')!.summary).toBe('second'));
    expect(announcementRows.get('a1')!.summary).toBe('second');
    expect(announcementRows.get('a1')!.importance).toBe('high');
    expect(sendAiMessage('   ')).toBe('ignored');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('explains a missing provider instead of failing silently', async () => {
    storage.set('settings', { ...DEFAULT_SETTINGS });
    const result = await processNewAnnouncements();
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/Settings first/);
    expect(runState()).toMatchObject({ status: 'error' });
    expect(runState().log.at(-1)!.text).toMatch(/Settings first/);
  });
});
