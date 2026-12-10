/**
 * CourseHome parser (/CourseHome.aspx — captures 38-40 accordion CS101,
 * 41-42 index-list CS201). Both layouts render lessons as
 * `lstWeeklySchedule_rptIndex_{group}_trLesson_{lesson}` rows:
 * lblLessonSrNo, lbtnViewLesson (title + postback href), per-lesson content
 * icons (Reading Content / Assessment / Video), discussion "Open"/"Closed",
 * lblLessonDuration ("00:18:53" or "N/A"), a fa-check watched marker and a
 * "Revise" badge. The accordion layout wraps groups in Week 01..16 items and
 * marks one "(Current)"; the index layout has one unlabeled group.
 *
 * Honest limits (see LMS_FINDINGS §2): the DOM contains ALL weeks, including
 * future ones, so "lectures released so far" cannot be derived from this page;
 * only the "(Current)" week marker hints at it (weeksReleased). The Home
 * grid's current-lesson number is the student's position, not a release count.
 */
import { textOf, type PDocument, type PElement } from '../dom';
import { extractCourseCode, isLoginPage } from './detect';
import { SkippedRowSchema, type CourseHomeData, type CourseHomeParseResult, type Lesson, type SkippedRow, type WeekGroup } from './models';

/** "00:18:53" -> seconds; "N/A" or unparsable -> null. */
export function parseDurationSec(raw: string): number | null {
  const m = /^(\d{1,2}):(\d{2}):(\d{2})$/.exec(raw.trim());
  if (!m) return null;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

function kindOf(iconTitle: string): 'reading' | 'assessment' | 'video' | null {
  const t = iconTitle.toLowerCase();
  if (t.includes('reading')) return 'reading';
  if (t.includes('assessment')) return 'assessment';
  if (t.includes('video')) return 'video';
  return null;
}

function parseLessonRow(row: PElement): Lesson | null {
  const view = row.querySelector('[id*="_lbtnViewLesson_"]');
  const title = view?.getAttribute('title') || (view ? textOf(view) : '');
  if (!title) return null;
  const srRaw = row.querySelector('[id*="_lblLessonSrNo_"]');
  const srNo = Number(/(\d+)/.exec(srRaw ? textOf(srRaw) : '')?.[1] ?? 0);
  const durRaw = row.querySelector('[id*="_lblLessonDuration_"]');
  const durationSec = durRaw ? parseDurationSec(textOf(durRaw)) : null;

  let watched = false;
  let discussion: Lesson['discussion'] = 'none';
  const contentKinds = new Set<Lesson['contentKinds'][number]>();
  for (const el of row.querySelectorAll('i')) {
    const cls = el.getAttribute('class') ?? '';
    if (cls.includes('fa-check')) watched = true;
    const iconTitle = el.getAttribute('title');
    if (iconTitle) {
      const kind = kindOf(iconTitle);
      if (kind) contentKinds.add(kind);
    }
  }
  for (const span of row.querySelectorAll('span')) {
    const t = textOf(span).toLowerCase();
    if (t === 'open') discussion = 'open';
    else if (t === 'closed') discussion = 'closed';
  }
  const revise =
    row.querySelector('span.badge') !== null &&
    /revise/i.test(row.querySelector('span.badge')!.getAttribute('title') ?? textOf(row.querySelector('span.badge')!));

  const href = view?.getAttribute('href') ?? null;
  const postback = href
    ? (/__doPostBack\('([^']+)'/g.exec(href)?.[1] ??
      /WebForm_PostBackOptions\("([^"]+)"/g.exec(href)?.[1])
    : undefined;

  return {
    srNo,
    title,
    postbackName: postback,
    durationSec,
    watched,
    discussion,
    contentKinds: [...contentKinds],
    revise,
  };
}

function parseGroupActivities(doc: PDocument, group: number): WeekGroup['activities'] {
  const activities: WeekGroup['activities'] = [];
  for (const el of doc.querySelectorAll(`[id^="MainContent_lstWeeklySchedule_rptIndex_${group}_trActivity_"]`)) {
    const link = el.querySelector('[id*="_lbtnActivity_"]');
    const title = link ? textOf(link) : '';
    if (!title) continue;
    const href = link?.getAttribute('href') ?? null;
    const postback = href
      ? (/__doPostBack\('([^']+)'/g.exec(href)?.[1] ??
        /WebForm_PostBackOptions\("([^"]+)"/g.exec(href)?.[1])
      : undefined;
    activities.push({ title, postbackName: postback });
  }
  return activities;
}

function parseWeekLabel(raw: string): { label: string; current: boolean } {
  const current = /\(current\)/i.test(raw);
  const m = /Week\s*\d+/.exec(raw);
  return { label: m ? m[0] : raw.trim(), current };
}

export function parseCourseHome(doc: PDocument): CourseHomeParseResult {
  if (isLoginPage(doc)) {
    return { outcome: 'login-required', reason: 'Login page detected' };
  }
  const heading = doc.querySelector('h3.m-subheader__title');
  const courseCode = heading ? (extractCourseCode(textOf(heading)) ?? '') : '';

  // Collect lesson rows group by group, in DOM order.
  const rows: PElement[] = [...doc.querySelectorAll('[id*="lstWeeklySchedule_rptIndex_"][id*="_trLesson_"]')];
  if (rows.length === 0) {
    return { outcome: 'unrecognised', reason: 'No lstWeeklySchedule lesson rows found' };
  }
  const groups = new Map<number, Lesson[]>();
  const skipped: SkippedRow[] = [];
  for (const row of rows) {
    const m = /rptIndex_(\d+)_trLesson_(\d+)$/.exec(row.id);
    if (!m) continue;
    const group = Number(m[1]);
    const lesson = parseLessonRow(row);
    if (lesson) {
      const list = groups.get(group) ?? [];
      list.push(lesson);
      groups.set(group, list);
    } else {
      skipped.push(SkippedRowSchema.parse({ index: Number(m[2]), title: '', reason: 'lesson row has no viewable title' }));
    }
  }

  // Accordion week labels, in DOM order.
  const weekTitles: { label: string; current: boolean }[] = [];
  for (const el of doc.querySelectorAll('.m-accordion__item-title')) {
    const text = textOf(el);
    if (/^Week\s*\d+/i.test(text)) weekTitles.push(parseWeekLabel(text));
  }
  const layout: CourseHomeData['layout'] = weekTitles.length > 1 ? 'accordion' : 'index';

  const groupIndexes = [...groups.keys()].sort((a, b) => a - b);
  const weeks: WeekGroup[] = groupIndexes.map((group, i) => {
    const title = layout === 'accordion' ? (weekTitles[i] ?? null) : null;
    return {
      index: i,
      label: title?.label ?? null,
      current: title?.current ?? false,
      lessons: groups.get(group)!,
      activities: parseGroupActivities(doc, group),
    };
  });

  return {
    outcome: 'ok',
    data: { courseCode, layout, weeks, skipped },
  };
}

/** Aggregate numbers for the planner and onboarding cards. */
export function courseHomeTotals(data: CourseHomeData): {
  lessonsTotal: number;
  watched: number;
  durationSec: number | null;
  weeklyGroups: number;
  /** 1-based week the LMS marks "(Current)", null when unmarked. */
  weeksReleased: number | null;
} {
  let lessonsTotal = 0;
  let watched = 0;
  let durationSec = 0;
  let allDurationsKnown = true;
  for (const week of data.weeks) {
    lessonsTotal += week.lessons.length;
    watched += week.lessons.filter((l) => l.watched).length;
    for (const lesson of week.lessons) {
      if (lesson.durationSec === null) allDurationsKnown = false;
      else durationSec += lesson.durationSec;
    }
  }
  const currentWeek = data.weeks.find((w) => w.current);
  return {
    lessonsTotal,
    watched,
    durationSec: allDurationsKnown ? durationSec : null,
    weeklyGroups: data.weeks.length,
    weeksReleased: currentWeek ? Number(/(\d+)/.exec(currentWeek.label ?? '')?.[1] ?? 0) || null : null,
  };
}
