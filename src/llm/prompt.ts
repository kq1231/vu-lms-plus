/**
 * Prompt for announcement processing (KEEP 5). Runs only when the student
 * clicks "Process with AI" (or types a message in the activity window). The
 * output format is fixed JSON.
 */
import type { LlmBatchResult } from '@/core/llm/schema';
import type { Announcement } from '@/core/schemas';

export interface PromptAnnouncement {
  id: string;
  courseCode: string;
  title: string;
  postedDate: string;
  /** Already cut to the per-announcement limit. */
  body: string;
}

export const SYSTEM_RULES = `You summarise LMS course announcements for a student.
Call the tool report_announcements once, with every announcement of the batch. Its input has exactly this shape:
{"results":[{"id":"<the announcement id>","summary":"2 to 3 sentences","importance":"high|normal|low","events":[{"kind":"quiz|assignment|gdb|exam|session|notice","title":"...","start_date":null,"end_date":null,"link":null,"track":false}]}]}
Rules:
- One result per announcement, with the same id, in the same order.
- importance is "high" for a deadline, a date change, an exam or a required action.
- Never guess a date: use null when the announcement does not state it. Dates are YYYY-MM-DD.
- link: copy a URL found in the announcement body (a meeting or join link) or null.
- track is true only for something that is NOT already listed on the course pages (not a regular quiz, assignment or GDB); use the announcement's own wording for its title.
- If an announcement has no event, give an empty events array.`;

function announcementsBlock(announcements: PromptAnnouncement[]): string {
  return [
    'Announcements:',
    ...announcements.map(
      (a) => `- id: ${a.id} | course: ${a.courseCode} | posted: ${a.postedDate.slice(0, 10)} | title: ${a.title}\n  body: ${a.body}`,
    ),
  ].join('\n');
}

/** The first request. `instruction` is a message the student typed in the activity window. */
export function buildUserPrompt(announcements: PromptAnnouncement[], instruction?: string): string {
  return [
    SYSTEM_RULES,
    instruction ? `\nThe student says (follow it): ${instruction}` : '',
    '',
    announcementsBlock(announcements),
  ].join('\n');
}

/** The follow-up sent when the first reply failed validation. */
export function buildRetryPrompt(prompt: string, problem: string): string {
  return `${prompt}\n\nYour previous reply was invalid: ${problem}\nAnswer again with valid JSON only.`;
}

/**
 * A later turn: the student typed a message after a report. The model gets
 * its own previous report and the message, and reports the WHOLE batch again
 * with the changes applied.
 */
export function buildFollowUpPrompt(
  announcements: PromptAnnouncement[],
  previous: LlmBatchResult,
  instruction: string,
): string {
  return [
    SYSTEM_RULES,
    '',
    announcementsBlock(announcements),
    `\nYour previous report:\n${JSON.stringify(previous)}`,
    `\nThe student says (apply it and report every announcement again, changed as asked):\n${instruction}`,
  ].join('\n');
}

/** Rough size shown to the student before anything is sent. */
export function approxSize(announcements: PromptAnnouncement[]): number {
  return buildUserPrompt(announcements).length;
}
