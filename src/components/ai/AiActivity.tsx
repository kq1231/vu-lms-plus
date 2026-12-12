/**
 * The AI activity window: what "Process with AI" is doing, live — each step,
 * the model's text as it streams, its tool call and arguments, and every
 * error. Mounted once above the routes (App), so it stays open across pages
 * and can be reopened from any of them; when closed during a run, a small
 * pill keeps the progress visible and brings the window back. The box at the
 * bottom sends a message to the run (applied to the model's next reply, or
 * the start of a new run when idle) and Stop ends a running run.
 */
import { useEffect, useRef, useState } from 'react';
import { DownloadIcon, SendIcon, SparklesIcon, SquareIcon } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { LLM_TOOL_NAME } from '@/core/llm/schema';
import { AI_LOG_MAX_CHARS, aiRunHeading, type AiLogEntry } from '@/core/llm/run';
import { setAiLiveOpen, useAiActions, useAiLiveOpen, useAiRun } from '@/hooks/useAiRun';
import { cn } from '@/lib/utils';

/** Tool arguments arrive as streamed JSON: show them indented once they parse. */
function readableToolText(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

const LABEL: Record<AiLogEntry['kind'], string> = {
  step: '',
  text: 'model',
  user: 'you',
  tool: `tool call · ${LLM_TOOL_NAME}`,
  error: 'error',
  ok: 'saved',
};

/** A blinking block cursor after the line that is still streaming. */
const CARET_CLASS = "after:animate-pulse after:content-['▍']";

function LogLine({ entry, streaming }: { entry: AiLogEntry; streaming: boolean }) {
  const colour = {
    step: 'text-muted-foreground',
    text: 'text-foreground',
    user: 'text-violet-700 dark:text-violet-400',
    tool: 'text-sky-700 dark:text-sky-400',
    error: 'text-destructive',
    ok: 'text-emerald-700 dark:text-emerald-400',
  }[entry.kind];
  return (
    <div className="flex flex-col gap-0.5">
      {LABEL[entry.kind] ? <span className="text-muted-foreground text-[10px] tracking-widest uppercase">{LABEL[entry.kind]}</span> : null}
      <pre
        className={cn('font-mono text-xs leading-relaxed whitespace-pre-wrap break-words', colour, streaming && CARET_CLASS)}
      >
        {entry.kind === 'step' || entry.kind === 'user' ? `› ${entry.text}` : entry.kind === 'tool' ? readableToolText(entry.text) || 'waiting for arguments…' : entry.text}
      </pre>
    </div>
  );
}

const MESSAGE_MAX = 4000;

export function AiActivity() {
  const open = useAiLiveOpen();
  const { state, running } = useAiRun();
  const actions = useAiActions();
  const [draft, setDraft] = useState('');
  const log = state?.log ?? [];
  const endRef = useRef<HTMLDivElement>(null);
  const lastLength = log.at(-1)?.text.length ?? 0;

  // Follow the stream: scroll to the newest line whenever it grows.
  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ block: 'end' });
  }, [open, log.length, lastLength]);

  const submit = (text: string): void => {
    const message = text.trim();
    if (!message) return;
    setDraft('');
    void actions.send(message);
  };

  const badge =
    state === null
      ? null
      : running
        ? { text: `${state.processed}/${state.total}`, className: 'bg-sky-600 text-white' }
        : state.status === 'done'
          ? { text: 'Finished', className: 'bg-emerald-600 text-white' }
          : { text: 'Stopped', className: 'bg-destructive text-white' };

  return (
    <>
      <Dialog open={open} onOpenChange={setAiLiveOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2">
              AI activity
              {badge ? <Badge className={badge.className}>{badge.text}</Badge> : null}
            </DialogTitle>
            <DialogDescription>
              {state ? aiRunHeading(state) : 'No AI run yet. Click "Process with AI" on the Inbox page.'}
            </DialogDescription>
          </DialogHeader>
          <div
            className="h-[55vh] overflow-y-auto rounded-md border bg-muted/40 p-3 font-mono"
            aria-live="polite"
            aria-label="AI activity log"
          >
            {log.length === 0 ? (
              <p className="text-muted-foreground text-xs">{running ? 'Connecting to the AI provider…' : 'Nothing logged yet.'}</p>
            ) : (
              <div className="flex flex-col gap-3">
                {log.map((entry, index) => (
                  <LogLine key={index} entry={entry} streaming={running && index === log.length - 1} />
                ))}
              </div>
            )}
            <div ref={endRef} />
          </div>
          {/* Talk to the run: a message shapes the next reply; Stop ends it. */}
          <form
            className="flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              submit(draft);
            }}
          >
            <Input
              value={draft}
              onChange={(event) => setDraft(event.target.value.slice(0, MESSAGE_MAX))}
              aria-label="Message to the AI"
              placeholder={
                running
                  ? 'Type a message — it is applied to the next reply…'
                  : 'Ask for a change (e.g. "shorter summaries") — it reworks the last run…'
              }
            />
            <Button type="submit" variant="outline" size="icon" aria-label="Send message" disabled={!draft.trim()}>
              <SendIcon />
            </Button>
            {running ? (
              <Button type="button" variant="destructive" onClick={() => void actions.stop()}>
                <SquareIcon data-icon="inline-start" />
                Stop
              </Button>
            ) : null}
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => void actions.downloadLog()}>
              <DownloadIcon data-icon="inline-start" />
              Download log
            </Button>
            {/* Hides the window only: a run keeps going, and the pill brings it back. */}
            <DialogClose asChild>
              <Button variant="outline">Hide</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {!open && running && state ? (
        <button
          type="button"
          onClick={() => setAiLiveOpen(true)}
          className="fixed bottom-4 left-4 z-50 inline-flex items-center gap-2 rounded-full border bg-background px-4 py-2 text-sm font-medium shadow-lg"
        >
          <SparklesIcon className="size-4 animate-pulse" aria-hidden />
          AI processing {state.processed} of {state.total} — show
        </button>
      ) : null}
    </>
  );
}
