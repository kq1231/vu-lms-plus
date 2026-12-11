/**
 * "Open in LMS" from the dashboard (KEEP 6). The dashboard never talks to the
 * LMS itself: it asks the background to load the LMS Home tab with a command,
 * and the content script clicks the course's real button. Other LMS pages
 * (a course's quiz list, announcements, course home) are not rebuilt.
 */
import { useCallback } from 'react';
import { browser } from 'wxt/browser';

import { OPEN_LMS, OPEN_LMS_PAGE, type LmsPageKind } from '@/core/sync/protocol';
import type { ItemType } from '@/core/schemas';

/** The real LMS page that lists one item type. */
export const PAGE_FOR_TYPE: Partial<Record<ItemType, LmsPageKind>> = {
  quiz: 'quizzes',
  assignment: 'assignments',
  gdb: 'gdb',
  session: 'announcements',
  notice: 'announcements',
  exam: 'announcements',
};

/** Open one course's page on the real LMS; returns whether the request was sent. */
export const openLmsPage = async (courseCode: string, kind: LmsPageKind): Promise<boolean> => {
  const response = (await browser.runtime
    .sendMessage({ type: OPEN_LMS_PAGE, courseCode, kind })
    .catch(() => undefined)) as { ok?: boolean } | undefined;
  return response?.ok === true;
};

/** Open (or focus) the LMS Home tab. */
export const openLmsHome = async (): Promise<void> => {
  await browser.runtime.sendMessage({ type: OPEN_LMS }).catch(() => undefined);
};

export function useOpenInLms() {
  return useCallback((courseCode: string, type: ItemType) => {
    void openLmsPage(courseCode, PAGE_FOR_TYPE[type] ?? 'announcements');
  }, []);
}
