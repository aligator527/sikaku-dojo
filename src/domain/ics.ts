/**
 * An iCalendar (.ics, RFC 5545) file for one exam: the exam day with a reminder the day before,
 * and a daily study session until then. Calendar apps (Google, Apple, Outlook) import it.
 */

export interface ExamCalendarInput {
  examId: string;
  examName: string;
  /** YYYY-MM-DD */
  examDate: string;
  /** YYYY-MM-DD; the daily session starts the next day. */
  today: string;
  /** Daily target of new questions (0: reviews only). */
  newPerDay: number;
  /** Page to open from the event. */
  url: string;
  /** Local time of the daily session, HH:MM. */
  time?: string;
  /** ISO timestamp for DTSTAMP (passed in so the output is deterministic). */
  now: string;
}

const compact = (day: string) => day.replaceAll('-', '');
const addDay = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(Date.UTC(y!, m! - 1, d! + n));
  return date.toISOString().slice(0, 10);
};
const stamp = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d+/, '').replace(/Z?$/, 'Z');

/** TEXT values: backslash, semicolon, comma and newline are escaped. */
export const escapeText = (s: string) =>
  s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Folds a content line at 75 octets (UTF-8), never inside a character. */
export function fold(line: string): string {
  const encoder = new TextEncoder();
  const out: string[] = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // continuation lines start with a space
    if (bytes + size > limit) {
      out.push(current);
      current = '';
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  out.push(current);
  return out.join('\r\n ');
}

export function examCalendar(input: ExamCalendarInput): string {
  const { examId, examName, examDate, today, newPerDay, url, now } = input;
  const [hh, mm] = (input.time ?? '20:00').split(':');
  const dtstamp = stamp(now);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//sikaku-dojo//study plan//JA',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:exam-${examId}-${compact(examDate)}@sikaku-dojo`,
    `DTSTAMP:${dtstamp}`,
    `DTSTART;VALUE=DATE:${compact(examDate)}`,
    `DTEND;VALUE=DATE:${compact(addDay(examDate, 1))}`,
    `SUMMARY:${escapeText(`${examName} 受験日`)}`,
    `URL:${url}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(`明日は${examName}の受験日です`)}`,
    'TRIGGER:-P1D',
    'END:VALARM',
    'END:VEVENT',
  ];
  const first = addDay(today, 1);
  const last = addDay(examDate, -1);
  if (first <= last) {
    const target = newPerDay > 0 ? `新しい問題 ${newPerDay}問と今日の復習` : '今日の復習と弱点ドリル';
    lines.push(
      'BEGIN:VEVENT',
      `UID:study-${examId}-${compact(examDate)}@sikaku-dojo`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART:${compact(first)}T${hh}${mm}00`,
      'DURATION:PT30M',
      `RRULE:FREQ=DAILY;UNTIL=${compact(last)}T235959`,
      `SUMMARY:${escapeText(`${examName} の学習`)}`,
      `DESCRIPTION:${escapeText(`目安：${target}\n${url}`)}`,
      `URL:${url}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeText(`${examName} の学習時間です`)}`,
      'TRIGGER:PT0S',
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}
