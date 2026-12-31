import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { usePublishCampaign, useRescore, useSaveCampaign } from '../../api/campaigns.js';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { Field, Form, Tick } from '../../components/Form.jsx';
import { Steps } from '../../components/Steps.jsx';
import { useToast } from '../../components/Toast.jsx';
import { DEGREE_LEVELS, MODE_LABELS } from '../../lib/campaign.js';
import { plural } from '../../lib/format.js';
import { SkillPicker } from './SkillPicker.jsx';
import { sumOf, WeightsEditor } from './WeightsEditor.jsx';

export const STEPS = { job: 'Job', skills: 'Skills and rules', weights: 'Weights', dates: 'Dates and link' };
const ORDER = Object.keys(STEPS);
/** Which step holds the input an error belongs to. */
const STEP_OF = { title: 'job', department: 'job', location: 'job', openings: 'job', jdText: 'job', weights: 'weights', startDate: 'dates', endDate: 'dates', visibility: 'dates', noticePeriodMode: 'dates', ctcMode: 'dates' };
const stepOf = (name) => STEP_OF[name.split('.')[0]] ?? 'skills';

export const JobFields = ({ campaign, isNew }) => (
  <>
    <Field label="Job description" name="jdText" rows={12} maxLength={20_000} defaultValue={campaign?.jdText} help="Candidates read this on the job page." />
    <div className="grid">
      <Field label="Job title" name="title" maxLength={120} defaultValue={campaign?.title} optional={isNew} help={isNew ? 'Leave it empty to use the title in the description' : undefined} />
      <Field label="Department" name="department" optional maxLength={80} defaultValue={campaign?.department ?? ''} />
      <Field label="Location" name="location" optional maxLength={80} defaultValue={campaign?.location ?? ''} />
      <Field label="Openings" name="openings" type="number" min="1" defaultValue={campaign?.openings ?? 1} />
    </div>
  </>
);

const listOf = (text) => text.split(',').map((t) => t.trim()).filter(Boolean);
const monthsOf = (years) => (years === '' ? null : Math.round(Number(years) * 12));
const yearsOf = (months) => (months == null ? '' : Number((months / 12).toFixed(2)));

/** The form's values in the shape the API takes. */
const toInput = (v, skills, weights) => ({
  title: v.title.trim(), department: v.department.trim() || null, location: v.location.trim() || null, openings: Number(v.openings), jdText: v.jdText.trim(),
  minMonths: monthsOf(v.minMonths) ?? 0, maxMonths: monthsOf(v.maxMonths), isFresherJob: v.isFresherJob === 'on', degreeRequired: v.degreeRequired === 'on',
  degreeRule: { minLevel: Number(v.degreeLevel), fields: listOf(v.degreeFields), orEquivalentExperience: v.degreeOrExperience === 'on' }, keywords: listOf(v.keywords),
  skills: skills.map(({ skillId, importance, needsReview }) => ({ skillId, importance, needsReview })), weights,
  startDate: v.startDate || null, endDate: v.endDate || null, visibility: v.visibility, noticePeriodMode: v.noticePeriodMode, ctcMode: v.ctcMode,
});
const stored = (c) => {
  const { skills, minMonths, maxMonths, isFresherJob, degreeRequired, degreeRule, keywords, weights } = c.currentVersion;
  return { title: c.title, department: c.department, location: c.location, openings: c.openings, jdText: c.jdText, startDate: c.startDate, endDate: c.endDate, visibility: c.visibility, noticePeriodMode: c.noticePeriodMode, ctcMode: c.ctcMode,
    minMonths, maxMonths, isFresherJob, degreeRequired, degreeRule, keywords, weights, skills: skills.map(({ skillId, importance, needsReview }) => ({ skillId, importance, needsReview })) };
};
/** The same whatever the order of an object's keys. */
const same = (a, b) => JSON.stringify(a, sorted) === JSON.stringify(b, sorted);
const sorted = (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v);

/** All steps are one form, so moving between them loses nothing. A draft is saved at each step; a live campaign only on Save. */
export function CampaignForm({ campaign }) {
  const isDraft = campaign.status === 'draft';
  const [params, setParams] = useSearchParams();
  const [skills, setSkills] = useState(campaign.currentVersion.skills);
  const [weights, setWeights] = useState(campaign.currentVersion.weights);
  const [askRescore, setAskRescore] = useState(null);
  const save = useSaveCampaign(campaign.id);
  const publish = usePublishCampaign(campaign.id);
  const toast = useToast();
  const navigate = useNavigate();
  const step = ORDER.includes(params.get('step')) ? params.get('step') : 'job';
  const go = (key) => setParams({ step: key });
  const isLast = step === ORDER.at(-1);
  const total = sumOf(weights);
  const error = publish.error ?? save.error;
  const v = campaign.currentVersion;

  // Shows the step the first problem is on; the summary then takes focus.
  useEffect(() => { const [name] = Object.keys(error?.fields ?? {}); if (name) go(stepOf(name)); }, [error]);

  async function submit(values, { onSuccess }) {
    const input = toInput(values, skills, weights);
    const before = stored(campaign);
    // Weights that do not add up yet stay in the form until they do.
    const changes = Object.fromEntries(Object.entries(input).filter(([key, value]) => !same(value, before[key]) && !(key === 'weights' && isDraft && total !== 100)));
    publish.reset();
    try {
      const saved = Object.keys(changes).length ? await save.mutateAsync(changes) : null;
      if (isDraft && isLast) await publish.mutateAsync();
      onSuccess(saved);
    } catch { /* The form shows it. */ }
  }
  function done(saved) {
    if (isDraft && !isLast) return go(ORDER[ORDER.indexOf(step) + 1]);
    if (isDraft) { toast('Campaign published. Share the apply link to get applications.'); return navigate(`/app/campaigns/${campaign.id}/details`); }
    if (saved?.newVersion && saved.scoredApplications > 0) return setAskRescore(saved.scoredApplications);
    return toast(saved ? 'Changes saved.' : 'There was nothing to change.');
  }

  const badWeights = total !== 100 && (isDraft ? isLast : true) && 'Weights must total 100.';
  const page = (key) => ({ hidden: key !== step, className: 'group' });
  return (
    <>
      <Steps steps={STEPS} current={step} />
      <Form mutation={{ mutate: submit, error, isPending: save.isPending || publish.isPending }} onDone={done} blocked={badWeights}
        submitLabel={!isDraft ? 'Save changes' : isLast ? 'Publish campaign' : 'Save and continue'}
        actions={step !== ORDER[0] && <Button kind="secondary" onClick={() => go(ORDER[ORDER.indexOf(step) - 1])}>Back</Button>}>
        <div {...page('job')}><JobFields campaign={campaign} /></div>

        <div {...page('skills')}>
          <SkillPicker skills={skills} onChange={setSkills} />
          <fieldset className="group">
            <legend>Experience</legend>
            <div className="grid">
              <Field label="At least, in years" name="minMonths" type="number" min="0" max="50" step="any" defaultValue={yearsOf(v.minMonths)} />
              <Field label="At most, in years" name="maxMonths" type="number" min="0" max="50" step="any" optional defaultValue={yearsOf(v.maxMonths)} />
            </div>
            <Tick name="isFresherJob" label="This job is for people starting out" defaultChecked={v.isFresherJob} />
          </fieldset>
          <fieldset className="group">
            <legend>Education</legend>
            <Tick name="degreeRequired" label="A degree is required" defaultChecked={v.degreeRequired} />
            <div className="grid">
              <Field label="Lowest level" name="degreeLevel" options={DEGREE_LEVELS} defaultValue={v.degreeRule.minLevel} />
              <Field label="Fields of study" name="degreeFields" optional defaultValue={v.degreeRule.fields.join(', ')} help="Put a comma between them" />
            </div>
            <Tick name="degreeOrExperience" label="The same in experience also counts" defaultChecked={v.degreeRule.orEquivalentExperience} />
          </fieldset>
          <Field label="Other keywords" name="keywords" optional defaultValue={v.keywords.join(', ')} help="Up to 10, with a comma between them. For example: payments, microservices" />
        </div>

        <div {...page('weights')}>
          <WeightsEditor weights={weights} onChange={setWeights} />
        </div>

        <div {...page('dates')}>
          <div className="grid">
            <Field label="Opens on" name="startDate" type="date" optional defaultValue={campaign.startDate ?? ''} help="Empty means as soon as it is published" />
            <Field label="Closes at the end of" name="endDate" type="date" optional defaultValue={campaign.endDate ?? ''} />
          </div>
          <Field label="Who can find it" name="visibility" options={[['public', 'Everyone, in the list of open jobs'], ['link_only', 'Only people who have the link']]} defaultValue={campaign.visibility} />
          <div className="grid">
            <Field label="Notice period" name="noticePeriodMode" options={Object.entries(MODE_LABELS)} defaultValue={campaign.noticePeriodMode} />
            <Field label="Current and expected CTC" name="ctcMode" options={Object.entries(MODE_LABELS)} defaultValue={campaign.ctcMode} />
          </div>
        </div>
      </Form>
      <RescoreDialog campaignId={campaign.id} count={askRescore} onClose={() => { setAskRescore(null); toast('Changes saved.'); }} />
    </>
  );
}

function RescoreDialog({ campaignId, count, onClose }) {
  const rescore = useRescore(campaignId);
  return (
    <Dialog open={count !== null} onClose={onClose} title="Scores may change. Re-score everyone now?" actions={(
      <>
        <Button kind="secondary" onClick={onClose}>Later</Button>
        <Button busy={rescore.isPending} busyLabel="Starting…" onClick={() => rescore.mutate(undefined, { onSuccess: onClose })}>Re-score all</Button>
      </>
    )}>
      <p>{plural(count ?? 0, 'candidate was', 'candidates were')} scored with the rules from before this change. Until you re-score, they are marked "Older rules".</p>
      {rescore.error && <p className="form__error" role="alert">{rescore.error.message}</p>}
    </Dialog>
  );
}
