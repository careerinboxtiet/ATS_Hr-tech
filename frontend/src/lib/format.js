const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const month = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });

/** 22 Dec 2026 */
export const formatDate = (iso) => day.format(new Date(iso));
/** Jul 2024, from { year, month } */
export const formatMonth = (m) => (m ? month.format(Date.UTC(m.year, m.month - 1)) : null);
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** 2 years 6 months */
export const formatDuration = (months) =>
  [months >= 12 && plural(Math.floor(months / 12), 'year'), (months % 12 || months < 12) && plural(months % 12, 'month')].filter(Boolean).join(' ');
const dayTime = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
/** 22 Dec 2026, 4:05 pm */
export const formatDateTime = (iso) => dayTime.format(new Date(iso));
/** What a date and time input holds, in this browser's time zone, from and to the ISO text the server uses. */
export const toLocalInput = (iso) => { const at = new Date(iso); return new Date(at - at.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };
export const fromLocalInput = (text) => (text ? new Date(text).toISOString() : undefined);
/** 2y 6m, for tables */
export const shortDuration = (months) => (months == null ? '–' : `${Math.floor(months / 12)}y ${months % 12}m`);
const rupees = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
/** ₹6.5 lakh */
export const formatLakh = (amount) => (amount == null ? null : `₹${rupees.format(amount / 100_000)} lakh`);
/** 3 to 5 years, 3 years or more, up to 2 years. Null when the job asks for none. */
export function formatExperience(min, max) {
  const years = (months) => rupees.format(months / 12);
  if (max != null) return min ? `${years(min)} to ${years(max)} years` : `Up to ${plural(Number(years(max)), 'year')}`;
  return min ? `${plural(Number(years(min)), 'year')} or more` : null;
}
export const daysSince = (iso) => Math.floor((Date.now() - new Date(iso)) / 86_400_000);
const longDay = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
/** Thursday, 31 Dec 2026 */
export const formatDay = (date) => longDay.format(date);
