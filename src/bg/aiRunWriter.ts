/**
 * The record of one AI run, written to storage as it goes (the `aiRun` key,
 * shape in core/llm/run). Streamed text arrives in many small pieces, so
 * writes are coalesced (at most one per tick) and the log itself stays
 * bounded (appendAiLog). The dashboard reads the record to show the run live.
 */
import { browser } from 'wxt/browser';

import { AI_RUN_KEY, AiRunStateSchema, appendAiLog, type AiLogKind, type AiRunState } from '@/core/llm/run';

/**
 * The run's record, written to storage as it goes. Streamed text arrives in
 * many small pieces, so writes are coalesced (at most one per tick) and the
 * log itself stays bounded (appendAiLog).
 */
export class AiRunWriter {
  state: AiRunState;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly now: () => Date;

  constructor(now: () => Date) {
    this.now = now;
    const at = now().toISOString();
    this.state = { status: 'running', startedAt: at, updatedAt: at, total: 0, processed: 0, failed: 0, ids: [], log: [] };
  }

  log(kind: AiLogKind, text: string, fresh = false): void {
    const at = this.now().toISOString();
    this.state = {
      ...this.state,
      updatedAt: at,
      log: fresh ? [...this.state.log, { at, kind, text }] : appendAiLog(this.state.log, { at, kind, text }),
    };
    this.schedule();
  }

  patch(change: Partial<Pick<AiRunState, 'total' | 'processed' | 'failed' | 'ids'>>): void {
    this.state = { ...this.state, ...change, updatedAt: this.now().toISOString() };
    this.schedule();
  }

  finish(status: 'done' | 'error', error?: string): void {
    this.state = {
      ...this.state,
      status,
      error,
      updatedAt: this.now().toISOString(),
      finishedAt: this.now().toISOString(),
    };
  }

  private schedule(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => void this.flush(), 150);
  }

  async flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    await browser.storage.local.set({ [AI_RUN_KEY]: AiRunStateSchema.parse(this.state) });
  }
}
