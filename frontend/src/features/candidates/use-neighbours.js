import { useSearchParams } from 'react-router';
import { useApplications } from '../../api/applications.js';
import { PAGE_SIZE } from '../../lib/constants.js';
import { candidateLink, unpackList } from '../../lib/list-link.js';
import { toQuery } from '../../lib/query.js';

/** The people before and after this one in the list it was opened from. If the list has changed since, it goes on from the nearest place. */
export function useNeighbours(campaignId, id) {
  const [params] = useSearchParams();
  const filters = unpackList(params.get('list'));
  const index = Math.max(0, Number(params.get('i')) || 0);
  const page = Math.floor(index / PAGE_SIZE) + 1;
  const offset = index % PAGE_SIZE;
  const at = (n) => ({ ...filters, page: n > 1 ? n : undefined });
  const here = useApplications(campaignId, at(page), { enabled: Boolean(filters) });
  // Only at the edge of a page is another one needed.
  const before = useApplications(campaignId, at(page - 1), { enabled: Boolean(filters) && offset === 0 && page > 1 });
  const after = useApplications(campaignId, at(page + 1), { enabled: Boolean(filters) && offset === PAGE_SIZE - 1 && here.data?.total > page * PAGE_SIZE });

  const back = `/app/campaigns/${campaignId}/candidates${toQuery(at(page))}`;
  const items = new Map([[page - 1, before], [page, here], [page + 1, after]].flatMap(([n, query]) => (query.data?.page === n ? query.data.items.map((a, i) => [(n - 1) * PAGE_SIZE + i, a.id]) : [])));
  const found = [...items].find(([, itemId]) => itemId === id)?.[0];
  const link = (i) => (items.has(i) ? candidateLink(items.get(i), filters, i) : null);
  return {
    back, total: here.data?.total, position: found === undefined ? null : found + 1,
    previous: link((found ?? index) - 1), next: link(found === undefined ? index : found + 1),
  };
}
