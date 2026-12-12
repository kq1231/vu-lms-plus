# LMS findings (M0.5)

Source of truth: `fixtures/raw/` (browser-capture kit by the owner, `kif-capture`).
Backed by captured files only. Anything without a file behind it is marked
"not captured / guess". `api/g-collect*.json` (Google Analytics) is ignored
everywhere. Captured 2026-12-10, one session, one student role.

Sanitized copies of the DOM snapshots live in `fixtures/sanitized/` (M0.3); file
names match the `dom/` references below.

## 1. Captured pages and confirmed URL patterns

45 DOM snapshots (`fixtures/raw/dom/*.html`, see `fixtures/raw/README.md` §3). Key ones for the extension:

| Page | URL | Captured as |
|---|---|---|
| Home / course list | `/Home.aspx` and `/Home.aspx?id=<guid>` | `dom/03,04,23,25,37` |
| Quiz list | `/Quiz/QuizList.aspx` | `dom/26` |
| Assignment list | `/Assignments/StudentAssignmentListView.aspx` | `dom/29,30,33,34` |
| Instructor comments | `/Assignments/InstructorComments.aspx?AssignID=1` | `dom/31,32,35,36` |
| GDB list | `/GDB/Default.aspx` | `dom/24` |
| Course home (CS101, accordion/video style) | `/CourseHome.aspx` | `dom/38,39,40` |
| Course home (CS201, index-list style) | `/CourseHome.aspx` | `dom/41,42` |
| Announcements list | `/Announcements/AnnouncementsList.aspx` | `dom/27,28` |
| Notice board | `/NoticeBoard/NoticeBoard.aspx` | `dom/43,44,45` |
| Grade book | `/GradeBook/GradeBook.aspx` | `dom/06,07` |
| To-do calendar | `/ActivityCalendar/ActivityCalendar.aspx` | `dom/05` |
| Progress timeline | `/ProgressTimeline/ProgressTimeline.aspx` | `dom/10-13` |
| Login (GET only; no login POST captured) | `/` | `dom/01,02` |

Also captured: AccountBook, LectureSchedule, Notes, MyStudyScheme, MyStudiedCourses,
e-ID card, StudentServices, CourseSelection (closed). Full list in `fixtures/raw/README.md` §3.

## 2. Confirmed selectors / structure

All id/name attributes below are read straight from the captured HTML files.

### Home — course list (`dom/04-Home.aspx-My-Courses-Fall-2026.html`, 150 KB)

- Course grid repeater: `MainContent_gvCourseList`. Rows are indexed `ctl00..ctl07`
  in the `name` attributes (`ctl00$MainContent$gvCourseList$ctlNN$...`) and `0..7`
  in the `id` attributes (`MainContent_gvCourseList_*_N`). 8 rows = 8 courses in this
  semester (CS101, CS201, CS201P, ECO401, ENG101, MTH202, MTH5101, VU001).
- Per course row, two parallel sets of controls:
  - **Anchor "course home" link**: `a#MainContent_gvCourseList_ibtnCourseHome_{i}` whose
    `href` is `javascript:__doPostBack('ctl00$MainContent$gvCourseList$ctlNN$ibtnCourseHome','')`.
    Clicking it navigates to `/CourseHome.aspx` (timeline.md +529.7s, +593.6s).
  - **Anchor hyperlinks with activity counts**: `a#MainContent_gvCourseList_hylnkAssignment_{i}`,
    `hylnkGDB_{i}`, `hylnkQuizList_{i}`, `hylnkAnnouncements_{i}`, `hylnkActivitySession_{i}`
    (all present for rows 0..7). E.g. `a#MainContent_gvCourseList_hylnkAssignment_1` ("1 Assignments")
    was clicked at +141.3s and led to `StudentAssignmentListView.aspx`.
  - **Image buttons** (`input type="image"`), the ones the old scraper used:
    `input#MainContent_gvCourseList_ibtnAssignments_{i}`, `ibtnGDB_{i}`, `ibtnQuizzes_{i}`,
    `imgActivitySession_{i}` — each `href`/postback name `ctl00$MainContent$gvCourseList$ctlNN$ibtnX`.
    Several are `disabled` per row (e.g. GDB disabled for CS201P row 2, see screen 4 summary).
  - **Announcements image button — the quirky id is CONFIRMED**: both the triple-n and the
    `_11` suffix really appear in the captured Home HTML:
    `name="ctl00$MainContent$gvCourseList$ctl00$ibtnnnouncements_11"`,
    `id="MainContent_gvCourseList_ibtnnnouncements_11_0"` (per row `_0.._7`).
    Clicking `ibtnnnouncements_11_0` navigated to `/Announcements/AnnouncementsList.aspx`
    (timeline.md +131.6s → +135.0s snapshot 27).
- Left/top menu links (all `__doPostBack` postback links): `a#lbtnHome`, `a#lbtnActivityCalendar`,
  `a#lbtnGradeBook`, `a#lbtnAccountBook`, `a#lbtnProgressTimeline`, `a#lbtnLectureSchedule`,
  `a#lbtnPersonalDiary`, `a#lbtnMyStudyScheme`, `a#lbtnMyStudiedCourses`, `a#lbtnStudentServices`,
  `a#lbtnCourseSelection` (same list repeats on every page; evidence: `26-initial.summary.json` links).

### Quiz list (`dom/26-initial.html`)

- URL `/Quiz/QuizList.aspx`. Tile repeater `MainContent_gvTileRepeaterQuiz`, items indexed
  `Label1_0`..`Label12_5` (6 quiz tiles for CS101 at capture time). Labels are generic
  (`Label1`, `Label2`, `Label5`, `Label10`, `Label12`...) — meaning per tile must be
  established from content when parsing (not captured for CS201 etc.).
- Page carries a notice: "To take Quiz in Chrome browser, It is mandatory to
  Install/Enable VU Quiz Firewall Extension" (summary `26-initial.summary.json` tables[0]).
- A "Back -> ../..." link and the shared menu are present. No quiz-attempt page captured.

### Assignment list (`dom/29-initial.html`, `dom/33`)

- URL `/Assignments/StudentAssignmentListView.aspx`. Tile repeater
  `MainContent_gvTileRepeaterAssignment` (`Label1..Label12_{i}`, plus
  `lblComments_{i}`, `lblDate_{i}`, `lblDueDate_{i}`, `lblScore_{i}`, `lblFilesize_{i}`,
  `FileSize_{i}`, `lblPayableAmount_{i}`).
- Actions inside tiles: `lbtnViewAssignmentFile_{i}` (postback: view assignment file),
  `imgBtnSubmit_1` (submit; present on row 1 of the CS201 capture, absent on row 0 —
  presumably only for open assignments), "Read Comments" anchor →
  `InstructorComments.aspx?AssignID=1` (timeline +154.1s).
- `dom/31/32/35/36` show `InstructorComments.aspx?AssignID=1` (comments tables).

### Empty list pages (captured live 2026-12-12 through "Debug capture")

Sanitized as `fixtures/sanitized/46` (ECO401 assignments), `47` (ENG101 assignments), `48` (VU001 quizzes).

- When a course has nothing of a kind, the LMS renders NO repeater at all: only the
  table frame `div#MainContent_divRecord` with its header row and no tiles.
- Quiz list adds `span#MainContent_lblmsgTile.error` — "No quiz exists for this course."
  (plus an empty `span#MainContent_lblMessage`); the assignment list has an empty
  `span#MainContent_lblerror.error`.
- Pages with items carry the same `divRecord` frame next to the tiles (fixtures 26, 29, 24),
  so "frame present AND no tiles" is the empty-list signature the parsers use (`empty`).
- Not captured: an empty GDB list; the GDB parser applies the same rule on the strength of
  the shared frame.

### GDB page — WAS captured (`dom/24-initial.html`)

- URL `/GDB/Default.aspx` (the course-level GDB list; reached by clicking
  `ibtnGDB_0` on Home, timeline +119.0s).
- Tile repeater `MainContent_gvTileRepeaterGDB` with 1 GDB tile at capture time:
  `lblTitle_0`, `lblStatus_0`, `lblSubmissionStatus_0`, `Label1..Label12_0`,
  `pnl_0`, and `lbtnView_0` (postback `ctl00$MainContent$gvTileRepeaterGDB$ctl00$lbtnView`).
- The GDB detail/message page (after "View") was NOT captured.

### Course home / lessons (`dom/38-40` CS101, `dom/41-42` CS201)

- URL `/CourseHome.aspx` for both layouts (same URL, different course types).
- **CS101 (accordion / short-video style — captured)**: `dom/38/39/40` (1.8 MB DOM each).
  Week tabs "Week 01".."Week 16" with "(Current)" marker, an accordion (`div#m_accordion_2`,
  `div#m_accordion_2_item_1_head`, clicked at +557.3s), and lesson rows carrying title,
  status ("Closed"), and video duration ("00:18:53") — see `38-initial.summary.json` tables[0].
- **CS201 (index/list style)**: `dom/41/42` (402 KB). No week tabs; `MainContent_divIndex`,
  `MainContent_lstWeeklySchedule_rptIndex_*`, side buttons `MainContent_btnliIndexPB`,
  `btnliOverviewPB`, `btnGradingSchemePB`, `btnBooksPB`, `btnFAQsPB`, `btnGlossaryPB`,
  `btnDownloadFilesPB`, `btnInternetLinksPB` (postback buttons for the sub-tabs).
- So both a normal course and an accordion-style short-video course were captured
  (CS201 = the list-style one, CS101 = the accordion one with video lessons; the
  classification of which is "normal" vs "short-video" beyond this is inference).

### Announcements list (`dom/27`, `dom/28`)

- URL `/Announcements/AnnouncementsList.aspx`.
- Structure: an update panel `div#MainContent_updatePanel` containing a repeater of
  announcement items `div#MainContent_accordionRepeater_Content_0..9` with headers
  `div.accordion-header`. Crucially, each header carries the announcement id directly:
  `onclick="toggleAccordion('237286', '0')"` (27-initial.html). So the itemId list is
  available from static HTML without any clicking.
- Controls: search `input#MainContent_txtSearchText` (maxlength 150, placeholder
  "Search in announcement title or date..."), `btnRefresh`, `btnLoadMore`
  (postback buttons — Load More is a form postback, not AJAX).
- Before expanding (`dom/27`) the `Content_*` divs are placeholders; after expanding
  two announcements (`dom/28`) the loaded bodies are in the DOM (hints in
  `28-...summary.json`). The `toggleAccordion` JS implementation itself was NOT captured
  in `js/snippets.md` (not found there).

## 3. How announcements load — the AJAX endpoint (major simplification)

Two captured requests: `api/027-POST-Announcements-AnnouncementsList.aspx-LoadAnnouncementDetails.json`
and `api/028-...` (both status 200, from clicking accordion headers at +136.9s / +138.5s).

- **Endpoint**: `POST /Announcements/AnnouncementsList.aspx/LoadAnnouncementDetailsWebMethod`
  — an ASP.NET page method (method name appended to the page URL).
- **Request headers**: `X-Requested-With: XMLHttpRequest`,
  `Content-Type: application/json; charset=utf-8` (from the api file). No ViewState or
  anti-forgery fields in the body.
- **Request body**: `{"itemId": "237286"}` — a JSON object with a single string `itemId`
  (the same id that appears in the accordion header's `onclick` attribute).
- **Response**: JSON object with a single field `d` (ASP.NET page-method wrapper) holding
  an **HTML string** of the announcement body, e.g. `<div><p ...><strong>Announcement: ...`.
  The page inserts this HTML into the `Content_N` div — confirmed by snapshot 28 whose
  DOM contains the same text as response `d`.
- **Comparison with the old assumption** (accordion click + `toggleAccordion` polling):
  no postback or polling is needed. A sync implementation can
  1. fetch `/Announcements/AnnouncementsList.aspx`, parse `accordion-header` `onclick`
     attributes for itemIds, then
  2. `fetch('/Announcements/AnnouncementsList.aspx/LoadAnnouncementDetailsWebMethod', {method:'POST', body: JSON.stringify({itemId})})`
     per item and use `d` directly.
  Caveat (not captured / guess): page methods require same-origin session cookies and
  possibly nothing else; ASP.NET page methods generally do not need `__VIEWSTATE`, but
  this must be verified live (M0.4).

## 4. Not captured (gaps for the next capture session, M0.2 leftovers)

- Quiz **attempt/take** page (inside a quiz; also nothing about the VU Quiz Firewall flow).
- GDB **detail / message / reply** page (after `lbtnView`).
- Assignment **submission** page (the page behind `imgBtnSubmit` / upload form).
- Any **exam/midterm/final** pages.
- Announcement **Load More / search results** states (postback behaviors unobserved).
- `toggleAccordion` / `UpdateToggleStatus` JS source (not in `js/snippets.md`).
- Login POST (only the login page DOM was captured; how session cookies are set is unobserved).
- Only the announcement page-method exists in `api/` — no other AJAX endpoints were observed;
  all other navigation seen was full-page WebForms postback.
- Only one semester, one role, one location (per capture-kit README §0).

## 5. Preliminary judgment on sync approach (INFERENCE, not fact)

All captured pages are classic ASP.NET WebForms: every page carries
`__VIEWSTATE`, `__VIEWSTATEGENERATOR`, `__EVENTVALIDATION`, `__EVENTTARGET`,
`__EVENTARGUMENT` hidden fields (grep across `dom/*.html`), and navigation is done via
`__doPostBack(...)` (confirmed in Home/Quiz/Assignment/GDB/Announcements HTML). There is
no SPA framework; the only observed AJAX is the announcement page method.

- **Approach A (headless postback via fetch from the content script)** looks *plausible*:
  simulating a control click means GETting the page, parsing `__VIEWSTATE` +
  `__EVENTVALIDATION` (+ possibly `__PREVIOUSPAGE`, which appears on CourseHome —
  `38-initial.html`), then POSTing form-encoded data with `__EVENTTARGET` set. The risk is
  ViewState/event-validation mismatches and unobserved hidden inputs (e.g. the
  `ctl00$...` tree of a grid row); nothing in the capture proves A works, and login/session
  cookie behavior is unobserved.
- **Approach B (hidden iframe clicks)** is the low-risk fallback: it lets the page's own
  JS do the postback, so no ViewState reconstruction. Cost: one iframe load per
  page/interaction, and cross-checking that no anti-framing headers break it (not
  captured — X-Frame-Options of these pages is unknown).
- **Approach C (background tab)** works for everything by construction but is the
  heaviest; keep as last resort.
- **Preliminary lean (guess)**: hybrid — plain `fetch`+parse for read-only listing pages
  (Home, QuizList, StudentAssignmentListView, GDB/Default: their data is in the initial
  GET response, no postback needed to *read*), direct page-method fetch for announcements
  body (§3), and iframe (B) only where an action must actually be performed or a read
  turns out to need a postback. **M0.4 live testing is still required** before any of
  this is treated as fact: test (1) direct GET of QuizList.aspx from a content script,
  (2) the announcement page-method fetch, (3) one simulated postback (A) vs iframe (B).

## 6. M0.4 live sync test (2026-12-10, VERIFIED on Abu's logged-in session)

Run from the page context of `Home.aspx` (same thing a content script can do). Evidence kept
locally in `fixtures/raw/m04-*.html` (gitignored). Home carried 8 course rows.

| # | Test | Result |
|---|------|--------|
| T1 | Plain `GET /Quiz/QuizList.aspx` | **FAILS**: 200 but redirected to `/Home.aspx` (159 KB of Home, no quiz tiles). |
| T3 | Hidden iframe → `/Quiz/QuizList.aspx` | **Framing is NOT blocked** (iframe readable), but the server redirected it to Home. No X-Frame-Options problem. |
| T4 | **A**: POST to `Home.aspx` with all hidden inputs + `btn.name + '.x'/'.y'` | **WORKS**: 200, final URL `/Quiz/QuizList.aspx`, real quiz page. |
| T5 | Several postbacks in a row, ~400 ms apart, different courses | **WORKS**: Assignments (`/Assignments/StudentAssignmentListView.aspx`), GDB (`/GDB/Default.aspx`), Quizzes. Page stayed logged in. |
| T6 | Course home (an `<a href="javascript:__doPostBack(...)">`, not an image button) | **WORKS** by posting `__EVENTTARGET=<name>&__EVENTARGUMENT=` instead of `.x/.y` (1.88 MB CourseHome). |
| T2 | Announcements: postback with `ibtnnnouncements_11`, then the page method | **WORKS**: list has 10 accordion headers with itemIds; `LoadAnnouncementDetailsWebMethod` returned `{d: html}` for each. |

### Decision: sync approach = A (headless postback), announcements via the page method

- Section 5's "plain GET works for listing pages" guess was **wrong** and is withdrawn.
- Every hidden input of the Home form is copied as-is (no ViewState reconstruction needed),
  because the POST goes to the same URL the form came from.
- The session is **per-page-state**: a plain GET of a listing page is redirected to Home.
  Sync must therefore always start from a fresh `GET Home.aspx`.
- Course home is large (~1.9 MB for the accordion course): fetch it less often than lists.

### Still unverified

- Whether repeated postbacks from one Home snapshot keep working after many courses in a
  row (tested 5 sequential), and whether the hidden inputs expire mid-sync (session timeout).
- "Load More" on announcements (older than the first 10) — not tested.
- Behaviour when the session has expired (expect a redirect to `LMS_LP.aspx`), to be
  confirmed in M3.
- Approach C (background tab) was not needed and not tested.
