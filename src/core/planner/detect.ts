/**
 * Pacing detection proposal (plan §6): if the course page shows accordion
 * groups, or has far more lessons than a standard course (over 60), propose
 * "short-video". Detection is ONLY a proposal — never applied silently, and
 * always carrying a human-readable reason.
 */
import type { CourseMode } from '../schemas';
import { DEFAULT_TOTALS } from './pacing';

export interface DetectedNumbers {
  /** Layout from CourseHome: 'accordion' (Week tabs) or 'index' (flat list). */
  layout: 'accordion' | 'index';
  /** Distinct weekly groups found. */
  weeklyGroups: number;
  /** Total lesson rows in the page. */
  lessonsTotal: number;
}

export interface PacingProposal {
  mode: CourseMode;
  reason: string;
}

const SHORT_VIDEO_LESSON_THRESHOLD = 60;

export function proposePacing(detected: DetectedNumbers): PacingProposal | null {
  const accordionLayout = detected.layout === 'accordion' && detected.weeklyGroups > 1;
  const manyLessons = detected.lessonsTotal > SHORT_VIDEO_LESSON_THRESHOLD;
  if (!accordionLayout && !manyLessons) return null;
  const mode: CourseMode = 'accordion';
  const reason =
    `found ${detected.weeklyGroups} weekly group${detected.weeklyGroups === 1 ? '' : 's'}, ` +
    `${detected.lessonsTotal} videos`;
  return { mode, reason };
}

/** The total the projection falls back to when the LMS never reveals one. */
export function defaultTotal(mode: CourseMode): number | null {
  return DEFAULT_TOTALS[mode];
}
