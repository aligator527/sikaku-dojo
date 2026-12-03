import { ArrowRight, CalendarPlus } from 'lucide-react';

import { daysBetween, summarize, toDateKey } from '../../domain/progress';
import { examCalendar } from '../../domain/ics';
import { studyPlan } from '../../domain/plan';
import { focusTopics, MIN_ANSWERED, readiness } from '../../domain/readiness';
import { t } from '../../i18n';
import { progress as actions } from '../../stores/progress';
import { useProgress } from '../hooks/useProgress';
import s from './Exam.module.css';

interface Props {
  examId: string;
  /** question id → topic ids */
  questions: { id: string; topics: string[] }[];
  /** 合格ライン as a share of the score (from the exam's mocks). */
  passRate: number;
  topicNames: Record<string, string>;
  /** The drill page; the panel links to its 弱点 mode. */
  drillHref: string;
  examName: string;
}

const pct = (v: number | null) => (v === null ? '—' : `${Math.round(v * 100)}`);

/** Personal summary for one exam: counts, 合格可能性の目安 with focus topics, and the 受験予定日. */
export default function ExamProgressPanel({
  examId,
  questions,
  passRate,
  topicNames,
  drillHref,
  examName,
}: Props) {
  const { progress, ready } = useProgress();
  const sum = summarize(
    progress,
    questions.map((q) => q.id),
  );
  const examDate = progress.goals[examId]?.examDate;
  const today = toDateKey(new Date());
  const r = readiness(progress, questions, passRate);
  const focus = ready && r.answered > 0 ? focusTopics(r, progress, questions) : [];
  const byTopic = new Map(r.topics.map((x) => [x.topic, x]));
  const plan = studyPlan(
    progress,
    questions.map((q) => q.id),
    examDate,
    today,
    focus.length > 0,
  );

  return (
    <section className={s.panel} aria-label={t.me.title}>
      <h2 className={s.panelTitle}>{t.me.title}</h2>
      <dl className={s.stats}>
        <div className={s.stat}>
          <dt>{t.me.answered}</dt>
          <dd>
            {ready ? sum.answered : '—'}
            <small>/ {sum.total}</small>
          </dd>
        </div>
        <div className={s.stat}>
          <dt>{t.me.accuracy}</dt>
          <dd>
            {ready ? pct(sum.accuracy) : '—'}
            <small>%</small>
          </dd>
        </div>
        <div className={s.stat}>
          <dt title={t.me.masteredHelp}>{t.me.mastered}</dt>
          <dd>{ready ? sum.mastered : '—'}</dd>
        </div>
      </dl>

      <div className={s.readiness}>
        <div className={s.readinessHead}>
          <h3 className={s.panelTitle}>{t.readiness.title}</h3>
          {ready && (
            <span className={`${s.readinessStatus} ${s[`status_${r.status}`]}`}>
              {t.readiness.status[r.status]}
            </span>
          )}
        </div>
        <div
          className={s.gauge}
          role="img"
          aria-label={`${t.readiness.estimate} ${ready ? pct(r.estimate) : '—'}%、${t.readiness.passLine} ${pct(passRate)}%`}
        >
          <span
            className={s.gaugeFill}
            style={{ width: `${ready && r.estimate !== null ? r.estimate * 100 : 0}%` }}
          />
          <span className={s.gaugePass} style={{ left: `${passRate * 100}%` }} />
        </div>
        <p className={s.gaugeLegend}>
          <span>
            {t.readiness.estimate} <strong className="num">{ready ? pct(r.estimate) : '—'}%</strong>
          </span>
          <span>
            {t.readiness.passLine} <span className="num">{pct(passRate)}%</span>
          </span>
        </p>
        {ready && r.status === 'insufficient' && (
          <p className={s.readinessNote}>{t.readiness.needMore(Math.max(0, MIN_ANSWERED - r.answered))}</p>
        )}
        {focus.length > 0 && (
          <>
            <h4 className={s.focusTitle}>{t.readiness.focus}</h4>
            <ol className={s.focusList}>
              {focus.map((id) => {
                const x = byTopic.get(id)!;
                return (
                  <li key={id}>
                    <span className={s.focusName}>{(topicNames[id] ?? id).split(/[（(]/)[0]}</span>
                    <span className={`${s.dim} num`}>
                      {Math.round(x.estimate * 100)}%・{t.readiness.topicLine(x.answered, x.total)}
                    </span>
                  </li>
                );
              })}
            </ol>
            <a className="btn btn--sm" href={`${drillHref}?scope=weak&start=1`}>
              {t.readiness.startWeak}
              <ArrowRight size={15} aria-hidden />
            </a>
          </>
        )}
        <p className={s.readinessNote}>{t.readiness.note}</p>
      </div>

      <div className={s.goal}>
        <label htmlFor={`goal-${examId}`}>{t.exam.goal}</label>
        <input
          id={`goal-${examId}`}
          type="date"
          className="input"
          value={examDate ?? ''}
          min={today}
          onChange={(e) => actions.setExamDate(examId, e.target.value || undefined)}
        />
        {ready && examDate && (
          <span className={s.countdown}>{t.exam.daysLeft(daysBetween(today, examDate))}</span>
        )}
      </div>
      {ready && plan.phase === 'build' && (
        <p className={s.readinessNote}>
          {t.plan.perDay(plan.newToday)}
          {plan.pace !== 'unknown' && `・${t.plan.pace[plan.pace]}`}
        </p>
      )}
      {ready && examDate && plan.phase !== 'over' && (
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          onClick={() => {
            const ics = examCalendar({
              examId,
              examName,
              examDate,
              today,
              newPerDay: plan.newToday,
              url: window.location.href,
              now: new Date().toISOString(),
            });
            const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
            const a = document.createElement('a');
            a.href = url;
            a.download = `sikaku-dojo-${examId}.ics`;
            a.click();
            URL.revokeObjectURL(url);
          }}
        >
          <CalendarPlus size={15} aria-hidden />
          {t.plan.calendar}
        </button>
      )}
      {ready && plan.phase === 'final' && <p className={s.readinessNote}>{t.plan.final}</p>}
      {ready && plan.overloaded && <p className={s.readinessNote}>{t.plan.overloaded}</p>}
    </section>
  );
}
