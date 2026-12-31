import { SkillChip } from '../../components/SkillChip.jsx';
import { ScoreParts, ScoreRing } from '../../components/Score.jsx';
import { Tabs, useTab } from '../../components/Tabs.jsx';
import { DetailsTab } from './DetailsTab.jsx';
import { HistoryTab } from './HistoryTab.jsx';
import { NotesTab } from './NotesTab.jsx';

const READ_ONLY = { fit: 'Fit', details: 'Details' };
const TABS = { ...READ_ONLY, notes: 'Notes', history: 'History' };

export function ScorePane({ detail, onShow, readOnly }) {
  const tabs = readOnly ? READ_ONLY : TABS;
  const tab = useTab(tabs);
  const { jdMatch, quality } = detail.scores;
  const missing = detail.fit.filter((s) => s.state === 'missing' && s.importance === 'required');
  return (
    <section className="review__score" aria-label="Score">
      <div className="tile">
        <div className="rings"><ScoreRing label="JD Match" total={jdMatch?.total} /><ScoreRing label="Resume Quality" total={quality?.total} /></div>
        {detail.olderRules && <p><span className="chip chip--older">Older rules</span></p>}
        {jdMatch && (
          <div className="missing">
            <h2>Missing required skills</h2>
            {missing.length ? <ul className="chips">{missing.map((s) => <li key={s.skillId}><SkillChip name={s.name} state="missing_required" /></li>)}</ul> : <p>None</p>}
          </div>
        )}
        <Tabs tabs={tabs} label="About this candidate" />
        {tab === 'fit' && <Fit detail={detail} onShow={onShow} />}
        {tab === 'details' && <DetailsTab detail={detail} readOnly={readOnly} />}
        {tab === 'notes' && <NotesTab applicationId={detail.application.id} />}
        {tab === 'history' && <HistoryTab applicationId={detail.application.id} />}
      </div>
    </section>
  );
}

const Fit = ({ detail: { scores: { jdMatch, quality }, resume }, onShow }) => (
  <>
    {!quality && <p>Not scored yet.</p>}
    {[['JD Match', jdMatch], ['Resume Quality', quality]].map(([title, score]) => score && (
      <section key={title}><h2>{title}</h2><ScoreParts score={score} text={resume?.text} onShow={onShow} /></section>
    ))}
    <p className="field__note">Scores help you decide. They don't decide for you.</p>
  </>
);
