import { describe, expect, it } from 'vitest';

import { auditSanitized, prepareDebugExport, sanitizeHtmlForExport } from './sanitize';

const VIEWSTATE =
  '/wEPDwUKMTU2NzQzMzY0MGRkbc0xJ2z0Z6ZHb6vV8LXrP0fVp0Tv7JkF9t3dExampleValue1234567890';

const DIRTY = `
<html><head><script>var sessionToken = "abc"; trackUser();</script></head>
<body>
<div class="header"><span>John Smith (BC210404214)</span><span>john.smith@example.com</span></div>
<input type="hidden" name="__VIEWSTATE" id="__VIEWSTATE" value="${VIEWSTATE}" />
<input type="hidden" name="__EVENTVALIDATION" value="/wEdAAKExampleValue123456" />
<input type="hidden" name="ctl00$MainContent$hfCourseCode" value="CS101" />
<span>Reg 402-VU-045678 must go too.</span>
</body></html>`;

describe('runtime debug-capture sanitizer', () => {
  it('removes the student ID, emails, name+ID headers and __VIEWSTATE values', () => {
    const { html, report } = sanitizeHtmlForExport(DIRTY);
    // Required proof: ID, email and __VIEWSTATE value are gone.
    expect(html).not.toContain('BC210404214');
    expect(html).not.toContain('john.smith@example.com');
    expect(html).not.toContain(VIEWSTATE);
    expect(html).toContain('[STUDENT_ID]');
    expect(html).toContain('[EMAIL]');
    expect(html).toContain('value="SANITIZED"');
    // The "NAME (ID)" header is redacted as a whole.
    expect(html).toContain('[REDACTED] ([STUDENT_ID])');
    expect(html).not.toContain('John Smith');
    // Non-sensitive values survive (parsers/labels stay usable).
    expect(html).toContain('CS101');
    // Script contents removed, tag kept.
    expect(html).not.toContain('sessionToken');
    expect(html.toLowerCase()).toContain('<script></script>');
    expect(report.hiddenFields).toBe(2);
    expect(report.scripts).toBe(1);
    expect(report.nameHeaders).toBe(1);
    expect(report.emails).toBeGreaterThanOrEqual(1);
  });

  it('blanked output passes the check:fixtures-style audit', () => {
    const { html, ok, findings } = prepareDebugExport(DIRTY);
    expect(ok, findings.join('; ')).toBe(true);
    expect(auditSanitized(html)).toEqual([]);
  });

  it('audit flags text that was never sanitized', () => {
    const findings = auditSanitized(DIRTY);
    expect(findings).toContain('unsanitized hidden-field value "__VIEWSTATE"');
    expect(findings).toContain('email-like string');
    expect(findings).toContain('student-ID-like string');
    expect(findings).toContain('registration-number-like string');
    expect(findings).toContain('name + student-ID header pattern');
    expect(findings).toContain('non-empty script contents');
  });

  it('does not redact plain course text or common words', () => {
    const { html, report } = sanitizeHtmlForExport(
      '<div>CS201 Quiz No. 1 due Dec 20, 2026. Contact the instructor.</div>',
    );
    expect(html).toContain('CS201 Quiz No. 1');
    expect(report.ids).toBe(0);
    expect(report.emails).toBe(0);
    expect(report.nameHeaders).toBe(0);
  });

  it('handles hidden inputs without a value attribute', () => {
    const { html } = sanitizeHtmlForExport('<input type="hidden" name="__EVENTTARGET" />');
    expect(html).toContain('name="__EVENTTARGET"');
    expect(html).toContain('value="SANITIZED"');
  });
});
