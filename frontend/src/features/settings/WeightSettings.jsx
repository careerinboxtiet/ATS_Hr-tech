import { useState } from 'react';
import { useSaveSettings, useSettings } from '../../api/company.js';
import { Form } from '../../components/Form.jsx';
import { PageTitle } from '../../components/PageTitle.jsx';
import { Loaded } from '../../components/states.jsx';
import { useToast } from '../../components/Toast.jsx';
import { sumOf, WeightsEditor } from '../campaigns/WeightsEditor.jsx';

export const WeightSettings = () => (
  <>
    <div className="intro"><PageTitle tab="Weights">Weights for new campaigns</PageTitle><p>A new campaign starts with these numbers, and HR can change them there. Campaigns you already have keep theirs.</p></div>
    <Loaded query={useSettings()} lines={6}>{({ defaultWeights }) => <Editor saved={defaultWeights} />}</Loaded>
  </>
);

function Editor({ saved }) {
  const [weights, setWeights] = useState(saved);
  const save = useSaveSettings();
  const toast = useToast();
  return (
    <Form mutation={{ ...save, mutate: (_, options) => save.mutate({ defaultWeights: weights }, options) }} onDone={() => toast('Weights saved.')} submitLabel="Save weights" blocked={sumOf(weights) === 100 ? undefined : 'Weights must total 100.'}>
      <WeightsEditor weights={weights} onChange={setWeights} />
    </Form>
  );
}
