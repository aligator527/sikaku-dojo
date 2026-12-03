import { studyPlan, type StudyPlan } from '../../domain/plan';
import { currentStreak, summarize, toDateKey } from '../../domain/progress';
import { focusTopics, readiness } from '../../domain/readiness';
import { t } from '../../i18n';
import { useProgress } from '../hooks/useProgress';
import { useIndexes } from '../hooks/useQuestionData';
import s from './Home.module.css';

export interface ExamRef {
  id: string;
  name: string;
  href: string;
  drillHref: string;
  mocksHref: string;
}

const drill = (href: string, query: string) => `${href}?${query}&start=1`;

/** The day's menu for one exam: what to do today, as links that start the right drill. */
function PlanLine({ exam, plan }: { exam: ExamRef; plan: StudyPlan }) {
  if (plan.phase === 'none')
    return (
      <p className={s.planNote}>
        <a href={exam.href}>{t.plan.noDate}</a>
      </p>
    );
  if (plan.phase === 'over') return <p className={s.planNote}>{t.plan.over}</p>;
  const items = [
    plan.reviewsToday > 0 && {
      label: t.plan.reviews(plan.reviewsToday),
      href: drill(exam.drillHref, 'scope=review'),
    },
    plan.newToday > 0 && {
      label: t.plan.newQuestions(plan.newToday),
      href: drill(exam.drillHref, `scope=unanswered&count=${plan.newToday}`),
    },
    plan.weakToday > 0 && {
      label: t.plan.weak(plan.weakToday),
      href: drill(exam.drillHref, `scope=weak&count=${plan.weakToday}`),
    },
    plan.phase === 'final' && { label: t.plan.mock, href: exam.mocksHref },
  ].filter((x): x is { label: string; href: string } => Boolean(x));
  return (
    <div className={s.plan}>
      <p className={s.planHead}>
        <span className={s.planDays}>{t.plan.daysLeft(plan.daysLeft!)}</span>
        {plan.pace !== 'unknown' && (
          <span className={`${s.pace} ${s[`pace_${plan.pace.replace('-', '')}`]}`}>
            {t.plan.pace[plan.pace]}
          </span>
        )}
        <span className="meta num">{t.plan.answeredToday(plan.answeredToday)}</span>
      </p>
      {plan.phase === 'final' && <p className={s.planNote}>{t.plan.final}</p>}
      {plan.overloaded && <p className={s.planNote}>{t.plan.overloaded}</p>}
      {items.length > 0 && (
        <p className={s.planItems}>
          <span className={s.planLabel}>{t.plan.today}</span>
          {items.map((item) => (
            <a key={item.href} className="btn btn--ghost btn--sm" href={item.href}>
              {item.label}
            </a>
          ))}
        </p>
      )}
    </div>
  );
}

/**
 * 今日のメニュー: the exams the learner has started, most recently practised first, each with
 * its progress and today's plan (reviews, new questions, weak topics) from the 受験予定日.
 * Renders nothing (and fetches nothing) for new visitors.
 */
export default function ContinueLearning({ exams }: { exams: ExamRef[] }) {
  const { progress, ready } = useProgress();
  const touched = new Set(Object.keys(progress.attempts).map((id) => id.slice(0, id.indexOf('/'))));
  const startedIds = exams
    .filter((e) => touched.has(e.id) || progress.goals[e.id]?.examDate)
    .map((e) => e.id);
  const indexes = useIndexes(ready ? startedIds : []);

  if (!ready || startedIds.length === 0 || indexes.status !== 'ready') return null;
  const today = toDateKey(new Date());

  const started = exams
    .filter((e) => startedIds.includes(e.id))
    .map((exam) => {
      const questions = indexes.value[exam.id] ?? [];
      const ids = questions.map((q) => q.id);
      const last = ids.reduce((latest, id) => {
        const at = progress.attempts[id]?.lastAt ?? '';
        return at > latest ? at : latest;
      }, '');
      const r = readiness(progress, questions, 0.6);
      const weak = r.answered > 0 && focusTopics(r, progress, questions).length > 0;
      const plan = studyPlan(progress, ids, progress.goals[exam.id]?.examDate, today, weak);
      return { exam, last, sum: summarize(progress, ids), plan };
    })
    .sort((a, b) => b.last.localeCompare(a.last));
  const streak = currentStreak(progress, today);

  return (
    <section className={s.continue}>
      <div className={s.continueHead}>
        <h2 className="section-title">{t.plan.menu}</h2>
        {streak > 0 && (
          <p className={s.streak}>
            {t.me.calendar.streak} <span className="num">{streak}</span>
            {t.me.calendar.days}
          </p>
        )}
      </div>
      <ul className={s.continueList}>
        {started.map(({ exam, sum, plan }) => (
          <li className={s.continueItem} key={exam.id}>
            <div className={s.continueRow}>
              <a href={exam.href}>{exam.name}</a>
              <span aria-label={`${sum.answered}/${sum.total}問解答`}>
                <span className={s.track}>
                  <span
                    className={s.fill}
                    style={{ width: `${sum.total ? (sum.answered / sum.total) * 100 : 0}%` }}
                  />
                </span>
                <span className="meta num">
                  {sum.answered}/{sum.total}
                  {sum.accuracy !== null && `・${Math.round(sum.accuracy * 100)}%`}
                </span>
              </span>
            </div>
            <PlanLine exam={exam} plan={plan} />
          </li>
        ))}
      </ul>
    </section>
  );
}
