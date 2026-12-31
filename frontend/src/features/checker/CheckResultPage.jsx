import { Link, useParams } from 'react-router';
import { useCheck } from '../../api/checks.js';
import { PageTitle } from '../../components/PageTitle.jsx';
import { ScoreCard } from '../../components/Score.jsx';
import { SkillChip } from '../../components/SkillChip.jsx';
import { ErrorState, NoAccess, Skeleton } from '../../components/states.jsx';
import { Tabs, useTab } from '../../components/Tabs.jsx';
import { formatDate } from '../../lib/format.js';
import { Tips } from './Tips.jsx';

const TABS = { tips: 'Tips', 'ats-view': 'What an ATS sees', skills: 'Skills' };

export function CheckResultPage() {
  const { checkId } = useParams();
  const { data: check, error, isPending, refetch } = useCheck(checkId);
  const tab = useTab(TABS);
  if (isPending) return <Skeleton />;
  if (!check) return ['NOT_FOUND', 'VALIDATION_FAILED'].includes(error.code) ? <NoAccess /> : <ErrorState error={error} onRetry={refetch} />;
  if (check.status === 'pending') return <><PageTitle key="wait">Checking your resume</PageTitle><p role="status">Reading your resume…</p><Skeleton /></>;
  if (check.status === 'failed') {
    return <><PageTitle key="failed" focus>We couldn't check this resume</PageTitle><p>Something went wrong on our side. <Link to="/me/checker">Start a new check</Link></p></>;
  }
  const { quality, jdMatch, jdProblem, resumeText } = check;
  return (
    <>
      <div className="heading-row">
        <div className="intro">
          <PageTitle key="ready" focus>Your resume check</PageTitle>
          <p>{check.fileName}, {formatDate(check.createdAt)}. We could read {check.parseRate}% of the main details.</p>
        </div>
        <Link className="button button--primary" to="/me/profile?section=resume">Replace resume</Link>
      </div>
      {jdProblem && <div className="notice"><p>We found no skills we know in this job description, so there is no JD Match. Paste the full text, with the requirements.</p></div>}
      <div className="scores">
        {jdMatch && <ScoreCard score={jdMatch} text={resumeText} />}
        <ScoreCard score={quality} text={resumeText} />
      </div>
      <Tabs tabs={TABS} label="Check results" />
      {tab === 'tips' && <Tips scores={[jdMatch, quality]} text={resumeText} />}
      {tab === 'ats-view' && <AtsView sections={check.atsView.sections} />}
      {tab === 'skills' && <Skills rows={check.skillsTable} hasJob={Boolean(jdMatch)} />}
      <p className="field__note"><Link to="/me/checker">Check again</Link> after you change your resume. {check.checksLeftToday} left today.</p>
    </>
  );
}

const AtsView = ({ sections }) => (
  <div className="ats">
    <p>This is the text in the order software reads it. If something is missing or mixed up here, a company may miss it too.</p>
    {sections.map((s, i) => (
      <section key={i} className="tile">
        <h2>{s.title ?? 'Top of the resume'}</h2>
        <p className="resume-text">{s.text || 'No text here'}</p>
      </section>
    ))}
  </div>
);

const GROUPS = [['required', 'The job asks for'], ['preferred', 'The job would like']];
const stateOf = ({ state, importance }) => (state === 'missing' ? `missing_${importance === 'required' ? 'required' : 'preferred'}` : state);

const Skills = ({ rows, hasJob }) => (!hasJob
  ? <p>Paste a job description when you check, and this shows which of its skills your resume has.</p>
  : GROUPS.map(([importance, title]) => {
    const group = rows.filter((r) => r.importance === importance);
    return group.length > 0 && (
      <section key={importance} className="tile">
        <h2>{title}</h2>
        <ul className="chips">{group.map((r) => <li key={r.name}><SkillChip name={r.name} state={stateOf(r)} impliedBy={r.impliedBy} /></li>)}</ul>
      </section>
    );
  }));
