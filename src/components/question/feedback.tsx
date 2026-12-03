import { ChevronRight, Circle, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import type { ChoiceStyle } from '../../config/catalog';
import type { Grade } from '../../domain/grading';
import { choiceLabel, DIFFICULTY_LABEL, FORMAT_LABEL, SOURCE_KIND_LABEL } from '../../domain/labels';
import type { ExamContext, Question, RubricStep, SelfCheck, SelfGrade } from '../../domain/question';
import { t } from '../../i18n';
import { AnswerTables, JournalTable } from './inputs';
import s from './Question.module.css';

export function QuestionMeta({
  question,
  exam,
  topicHref,
}: {
  question: Question;
  exam: ExamContext;
  /** Link each topic tag (the static question page links to the topic's question list). */
  topicHref?: (topicId: string) => string;
}) {
  const { source } = question;
  return (
    <div className={s.meta}>
      {question.topics.map((id) =>
        topicHref ? (
          <a className="tag tag--link" key={id} href={topicHref(id)}>
            {exam.topics[id] ?? id}
          </a>
        ) : (
          <span className="tag" key={id}>
            {exam.topics[id] ?? id}
          </span>
        ),
      )}
      <span className={source.kind === 'past' ? 'tag tag--past' : 'tag'} title={source.note}>
        {source.label ?? SOURCE_KIND_LABEL[source.kind]}
        {source.kind === 'adapted' && `（${SOURCE_KIND_LABEL.adapted}）`}
      </span>
      <span className="tag">
        {t.question.difficulty} {DIFFICULTY_LABEL[question.difficulty]}
      </span>
      {question.format !== 'single' && <span className="tag">{FORMAT_LABEL[question.format]}</span>}
    </div>
  );
}

export function QuestionBody({ question }: { question: Question }) {
  return (
    <>
      {question.passageHtml && (
        <div className={s.passage}>
          <span className={s.passageLabel}>{t.question.passage}</span>
          <div className="prose prose--tight" dangerouslySetInnerHTML={{ __html: question.passageHtml }} />
        </div>
      )}
      <div
        className={`${s.stem} prose prose--tight`}
        dangerouslySetInnerHTML={{ __html: question.stemHtml }}
      />
    </>
  );
}

/** "正解は ③" — or the full 仕訳 table for journal questions. */
export function AnswerKey({ question, choiceStyle }: { question: Question; choiceStyle: ChoiceStyle }) {
  let value: ReactNode;
  switch (question.format) {
    case 'single':
      value = choiceLabel(choiceStyle, question.answer);
      break;
    case 'multiple':
      value = question.answer.map((n) => choiceLabel(choiceStyle, n)).join('・');
      break;
    case 'numeric':
      value = `${question.answer.value.toLocaleString('ja-JP', { maximumFractionDigits: 10 })}${question.answer.unit ?? ''}`;
      break;
    case 'journal':
      return (
        <div className={s.answerKey} style={{ display: 'grid', width: '100%' }}>
          <span className={s.answerKeyLabel}>{t.question.answerIs}</span>
          <JournalTable entry={question.answer} />
        </div>
      );
    case 'table':
      return (
        <div className={s.answerKey} style={{ display: 'grid', width: '100%' }}>
          <span className={s.answerKeyLabel}>{t.question.answerIs}</span>
          <AnswerTables question={question} />
        </div>
      );
    case 'essay':
      return null;
  }
  return (
    <p className={s.answerKey}>
      <span className={s.answerKeyLabel}>{t.question.answerIs}</span>
      <span className={`${s.answerKeyValue} num`}>{value}</span>
    </p>
  );
}

export function Verdict({
  question,
  grade,
  choiceStyle,
}: {
  question: Question;
  grade: Grade;
  choiceStyle: ChoiceStyle;
}) {
  if (grade.correct === null) return null;
  const ok = grade.correct;
  const partial = !ok && grade.score > 0;
  return (
    <div className={`${s.verdict} ${ok ? s.verdictOk : s.verdictNg}`} role="status">
      <span className={s.verdictWord}>
        {ok ? (
          <Circle size={26} strokeWidth={2.8} aria-hidden />
        ) : (
          <X size={26} strokeWidth={2.8} aria-hidden />
        )}
        {ok ? t.question.correct : partial ? t.question.partial : t.question.incorrect}
      </span>
      {grade.cells && (
        <span className={`${s.cellsLine} num`}>
          {question.format === 'essay'
            ? t.question.selfScore(grade.cells.correct, grade.cells.total)
            : t.question.table.cells(grade.cells.correct, grade.cells.total)}
        </span>
      )}
      {/* Table questions mark each box in place, so the verdict does not repeat the whole table. */}
      {!ok && question.format !== 'essay' && question.format !== 'table' && (
        <AnswerKey question={question} choiceStyle={choiceStyle} />
      )}
    </div>
  );
}

interface ExplanationProps {
  question: Question;
  choiceStyle: ChoiceStyle;
  /** Controlled mode (drills, mocks). Leave both out to render a plain, JavaScript-free <details>. */
  open?: boolean;
  onToggle?: (open: boolean) => void;
  /** Lets an island elsewhere on the page open this block (see PracticeQuestion's explanationId). */
  id?: string;
  /** Essay only: called with the learner's self-assessment. */
  onSelfGrade?: (grade: SelfCheck) => void;
  selfGrade?: SelfCheck;
  /** Hide the "正解は …" line when a verdict above already shows it. */
  hideAnswerKey?: boolean;
}

/**
 * Step-by-step self-check against the rubric: tick the steps achieved, then record the score.
 * With `labels`, each step shows its criterion; without, the steps are numbered and refer to
 * the rubric printed above (the static question page).
 */
export function StepCheck({
  rubric,
  kind,
  value,
  onSubmit,
  labels,
}: {
  rubric: RubricStep[];
  kind: 'steps' | 'criteria';
  value?: SelfCheck;
  onSubmit: (check: SelfCheck) => void;
  labels: boolean;
}) {
  const submitted = typeof value === 'object' ? value.steps : null;
  const [checked, setChecked] = useState<number[]>(submitted ?? []);
  const shown = submitted ?? checked;
  const total = rubric.reduce((n, r) => n + r.points, 0);
  const got = shown.reduce((n, i) => n + (rubric[i]?.points ?? 0), 0);
  return (
    <div className={s.stepCheck}>
      <p className="meta">{kind === 'steps' ? t.question.stepCheckPrompt : t.question.criteriaCheckPrompt}</p>
      <ol className={labels ? s.steps : `${s.steps} ${s.stepsCompact}`}>
        {rubric.map((r, i) => (
          <li key={i}>
            <label>
              <input
                type="checkbox"
                checked={shown.includes(i)}
                disabled={submitted !== null}
                onChange={(e) => setChecked((c) => (e.target.checked ? [...c, i] : c.filter((x) => x !== i)))}
              />
              {labels ? (
                <span dangerouslySetInnerHTML={{ __html: r.html }} />
              ) : (
                <span>{kind === 'steps' ? t.question.step(i + 1) : t.question.criterion(i + 1)}</span>
              )}
              {kind === 'steps' && (
                <span className={`${s.stepPoints} num`}>{t.question.pointsLabel(r.points)}</span>
              )}
            </label>
          </li>
        ))}
      </ol>
      <div className={s.stepTotal}>
        <span className="num">{t.question.selfScore(got, total)}</span>
        {submitted === null && (
          <button type="button" className="btn btn--sm" onClick={() => onSubmit({ steps: checked })}>
            {t.question.recordSelfCheck}
          </button>
        )}
      </div>
    </div>
  );
}

/** Overall self-grade for essays without a rubric, or step check when there is one. */
export function SelfAssessment({
  rubric,
  kind,
  onSelfGrade,
  selfGrade,
  labels,
}: {
  rubric: RubricStep[];
  kind: 'steps' | 'criteria';
  onSelfGrade: (grade: SelfCheck) => void;
  selfGrade?: SelfCheck;
  labels: boolean;
}) {
  return rubric.length > 0 ? (
    <StepCheck rubric={rubric} kind={kind} value={selfGrade} onSubmit={onSelfGrade} labels={labels} />
  ) : (
    <SelfGradeButtons
      onSelfGrade={onSelfGrade}
      selfGrade={typeof selfGrade === 'string' ? selfGrade : undefined}
    />
  );
}

export function SelfGradeButtons({
  onSelfGrade,
  selfGrade,
}: {
  onSelfGrade: (grade: SelfGrade) => void;
  selfGrade?: SelfGrade;
}) {
  return (
    <div className={s.selfGrade}>
      <p className="meta">{t.question.selfGradePrompt}</p>
      <div className={s.selfGradeButtons}>
        {(['good', 'partial', 'poor'] as const).map((g) => (
          <button
            key={g}
            type="button"
            className={selfGrade === g ? 'btn btn--sm' : 'btn btn--ghost btn--sm'}
            aria-pressed={selfGrade === g}
            onClick={() => onSelfGrade(g)}
          >
            {t.question.selfGrade[g]}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Answer + explanation inside a native <details>: readable without JavaScript and
 * present in the static HTML (so it is indexed by site search and search engines).
 * The summary label follows the open state through CSS, so it also works unhydrated.
 */
export function Explanation({
  question,
  choiceStyle,
  open,
  onToggle,
  id,
  onSelfGrade,
  selfGrade,
  hideAnswerKey = false,
}: ExplanationProps) {
  const controlled = onToggle !== undefined;
  return (
    <details
      id={id}
      className={s.explain}
      {...(controlled ? { open, onToggle: (e) => onToggle(e.currentTarget.open) } : {})}
    >
      <summary>
        <ChevronRight size={16} aria-hidden />
        <span className={s.whenClosed}>{t.question.showAnswer}</span>
        <span className={s.whenOpen}>{t.question.hideAnswer}</span>
      </summary>
      <div className={s.explainBody}>
        {question.format === 'essay' ? (
          <>
            <section>
              <h3 className={s.explainTitle}>{t.question.modelAnswer}</h3>
              <div
                className={`${s.modelAnswer} prose prose--tight`}
                dangerouslySetInnerHTML={{ __html: question.modelAnswerHtml }}
              />
            </section>
            {question.rubric.length > 0 && (
              <section>
                <h3 className={s.explainTitle}>{t.question.rubric}</h3>
                {onSelfGrade ? (
                  <StepCheck
                    rubric={question.rubric}
                    kind={question.rubricKind}
                    value={selfGrade}
                    onSubmit={onSelfGrade}
                    labels
                  />
                ) : (
                  <ol className={question.rubricKind === 'steps' ? s.rubric : s.criteria}>
                    {question.rubric.map((r, i) => (
                      <li key={i}>
                        <span dangerouslySetInnerHTML={{ __html: r.html }} />
                        {question.rubricKind === 'steps' && (
                          <span className={`${s.stepPoints} num`}>{t.question.pointsLabel(r.points)}</span>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            )}
            {onSelfGrade && question.rubric.length === 0 && (
              <SelfGradeButtons
                onSelfGrade={onSelfGrade}
                selfGrade={typeof selfGrade === 'string' ? selfGrade : undefined}
              />
            )}
          </>
        ) : (
          !hideAnswerKey && <AnswerKey question={question} choiceStyle={choiceStyle} />
        )}
        {question.explanationHtml.trim() && (
          <section>
            <h3 className={s.explainTitle}>{t.question.explanation}</h3>
            <div className="prose" dangerouslySetInnerHTML={{ __html: question.explanationHtml }} />
          </section>
        )}
      </div>
    </details>
  );
}
