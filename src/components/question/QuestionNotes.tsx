import { NotebookPen } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { MISTAKE_REASONS } from '../../domain/progress';
import { t } from '../../i18n';
import { progress as actions } from '../../stores/progress';
import { useProgress } from '../hooks/useProgress';
import s from './Question.module.css';

/** 間違えた理由: one tap after a wrong answer; tapping the chosen reason again clears it. */
export function MistakeReasons({ questionId }: { questionId: string }) {
  const { progress } = useProgress();
  const chosen = progress.reasons[questionId]?.reason;
  return (
    <div className={s.reasons} role="group" aria-label={t.notes.reasonTitle}>
      <span className={s.reasonsTitle}>{t.notes.reasonTitle}</span>
      {MISTAKE_REASONS.map((r) => (
        <button
          key={r}
          type="button"
          className={`${s.reason} ${chosen === r ? s.reasonOn : ''}`}
          aria-pressed={chosen === r}
          onClick={() => actions.setReason(questionId, chosen === r ? undefined : r)}
        >
          {t.notes.reasons[r]}
        </button>
      ))}
    </div>
  );
}

/** The toggle for the action row. */
export function NoteButton({ open, has, onToggle }: { open: boolean; has: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="btn btn--quiet btn--sm" aria-expanded={open} onClick={onToggle}>
      <NotebookPen size={16} aria-hidden />
      {has ? t.notes.edit : t.notes.add}
    </button>
  );
}

/** メモ: saved to this browser as you type (and on leaving the box). */
export function NoteEditor({ questionId }: { questionId: string }) {
  const { progress } = useProgress();
  const saved = progress.notes[questionId]?.text ?? '';
  const [text, setText] = useState(saved);
  const [status, setStatus] = useState<'idle' | 'saved'>('idle');
  const timer = useRef<number | undefined>(undefined);

  // Pick up the stored note once progress has loaded (or changed in another tab).
  useEffect(() => {
    setText((current) => (current === '' ? saved : current));
  }, [saved]);

  const save = (value: string) => {
    window.clearTimeout(timer.current);
    if (value === saved) return;
    actions.setNote(questionId, value);
    setStatus('saved');
  };

  return (
    <div className={s.note}>
      <textarea
        aria-label={t.notes.title}
        placeholder={t.notes.placeholder}
        value={text}
        maxLength={2000}
        onChange={(e) => {
          const value = e.target.value;
          setText(value);
          setStatus('idle');
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => save(value), 600);
        }}
        onBlur={() => save(text)}
      />
      <p className={s.noteStatus} aria-live="polite">
        {status === 'saved' ? t.notes.saved : t.notes.local}
      </p>
    </div>
  );
}
