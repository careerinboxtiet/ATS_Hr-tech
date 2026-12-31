/** The short name of a company, like "satya-foods" for "Satya Foods". */
export const slugOf = (name) => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
