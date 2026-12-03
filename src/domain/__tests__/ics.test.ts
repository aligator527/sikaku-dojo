import { describe, expect, it } from 'vitest';

import { escapeText, examCalendar, fold } from '../ics';

const base = {
  examId: 'toukei-2',
  examName: '統計検定2級',
  examDate: '2026-12-20',
  today: '2026-12-03',
  newPerDay: 12,
  url: 'https://example.com/exams/toukei-2/',
  now: '2026-12-03T01:02:03.456Z',
};

describe('examCalendar', () => {
  const ics = examCalendar(base);
  const unfolded = ics.replace(/\r\n /g, '');

  it('is a calendar with CRLF line endings', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toContain('\n');
  });

  it('has the exam day with a reminder the day before', () => {
    expect(unfolded).toContain('DTSTART;VALUE=DATE:20261220');
    expect(unfolded).toContain('DTEND;VALUE=DATE:20261221');
    expect(unfolded).toContain('SUMMARY:統計検定2級 受験日');
    expect(unfolded).toContain('TRIGGER:-P1D');
    expect(unfolded).toContain('DTSTAMP:20261203T010203Z');
  });

  it('repeats a study session daily until the day before the exam', () => {
    expect(unfolded).toContain('DTSTART:20261204T200000');
    expect(unfolded).toContain('RRULE:FREQ=DAILY;UNTIL=20261219T235959');
    expect(unfolded).toContain('新しい問題 12問と今日の復習');
  });

  it('leaves the session out when the exam is tomorrow', () => {
    const soon = examCalendar({ ...base, examDate: '2026-12-04' });
    expect(soon).not.toContain('RRULE');
  });
});

describe('fold and escape', () => {
  it('folds long lines at 75 octets without splitting characters', () => {
    const line = `SUMMARY:${'統計'.repeat(40)}`;
    const parts = fold(line).split('\r\n');
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(new TextEncoder().encode(p).length).toBeLessThanOrEqual(75);
    expect(parts.map((p, i) => (i === 0 ? p : p.slice(1))).join('')).toBe(line);
  });

  it('escapes TEXT special characters', () => {
    expect(escapeText('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne');
  });
});
