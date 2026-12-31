/** "?a=1&b=2" from an object, without the empty values. */
export function toQuery(values) {
  const query = new URLSearchParams(Object.entries(values).filter(([, v]) => v !== undefined && v !== null && v !== ''));
  return query.size ? `?${query}` : '';
}
