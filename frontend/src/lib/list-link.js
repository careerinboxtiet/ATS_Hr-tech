/** The list someone came from travels with the link to a candidate, so Previous, Next and Back know it (03 §5.3). */
export const packList = (query) => btoa(new URLSearchParams(query).toString()).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
export function unpackList(text) {
  try { return text === null ? null : Object.fromEntries(new URLSearchParams(atob(text.replaceAll('-', '+').replaceAll('_', '/')))); } catch { return null; }
}
export const candidateLink = (id, filters, index) => {
  const { page: _, ...rest } = filters;
  return `/app/applications/${id}?${new URLSearchParams({ list: packList(rest), i: index })}`;
};
