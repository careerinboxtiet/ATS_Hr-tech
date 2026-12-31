/** Today's date where the person or company is: "2026-12-22". */
export const today = (timeZone) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());

/** The API shows months as { year, month }, the database and the engine count them (year * 12 + month - 1). */
export const toMonthObject = (month) => (month === null || month === undefined ? null : { year: Math.floor(month / 12), month: (month % 12) + 1 });
export const toMonthNumber = ({ year, month }) => year * 12 + month - 1;
