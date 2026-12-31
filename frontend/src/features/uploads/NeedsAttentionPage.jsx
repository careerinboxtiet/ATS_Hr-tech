import { Link, useOutletContext, useSearchParams } from 'react-router';
import { useAttention } from '../../api/bulk.js';
import { Paging } from '../../components/Paging.jsx';
import { EmptyState, Loaded } from '../../components/states.jsx';
import { ATTENTION_LABELS } from '../../lib/bulk.js';
import { ItemTable } from './ItemTable.jsx';

export function NeedsAttentionPage() {
  const campaign = useOutletContext();
  const [params] = useSearchParams();
  const reason = params.get('reason') ?? '';
  return (
    <>
      <nav className="pills" aria-label="Reason">
        {[['', 'All'], ...Object.entries(ATTENTION_LABELS)].map(([key, text]) => <Link key={key} to={key ? `?reason=${key}` : '?'} replace aria-current={key === reason ? 'page' : undefined}>{text}</Link>)}
      </nav>
      <Loaded query={useAttention(campaign.id, { reason, page: params.get('page') })}>
        {({ items, ...paging }) => (items.length === 0
          ? <EmptyState action={reason && <Link className="button button--secondary" to="?">Show all</Link>}>{reason ? 'No files with this reason.' : 'Nothing needs your attention.'}</EmptyState>
          : <><ItemTable items={items} /><div className="list-foot"><Paging {...paging} /></div></>)}
      </Loaded>
    </>
  );
}
