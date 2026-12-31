/** Every number the scores depend on (08 §9). Values marked [Tune] may change only with ENGINE_VERSION. */
export const DEFAULT_JD_WEIGHTS = Object.freeze({
  hard_skills: 40, job_title: 15, experience: 15, education: 10, soft_skills: 10, keywords: 10,
});

export const CREDIT = { proven: 1, listed: 0.6, impliedFactor: 0.8 }; // [Tune]
export const IMPORTANCE = { required: 2, preferred: 1 };
export const TITLE_RATIO = { exact: 1, family: 0.7, words: 0.4, wordShare: 0.5 }; // [Tune]
export const EDUCATION_RATIO = { match: 1, otherField: 0.5 }; // [Tune]
export const FRESHER = { fullMonths: 6, perProject: 0.25, maxProjects: 2 }; // [Tune]

export const QUALITY_MAX = Object.freeze({
  parse_format: 25, sections: 20, measurable_results: 20, action_verbs: 15, length: 10, contact: 10,
});
export const FORMAT_POINTS = { parseRate: 15, order: 3, headings: 3, dates: 2, datesMostly: 1, datesMostlyShare: 0.8, hidden: 2 };
export const SECTION_POINTS = { experience: 7, education: 5, skills: 5, summary: 3 };
export const RESULT_TARGET = 0.4; // [Tune]
export const VERB_TARGET = 0.7; // [Tune]
export const LENGTH = { // [Tune]
  pages: 6, onePageOver: 3, bullets: 4, minWords: 8, maxWords: 30, bulletTarget: 0.7,
  minResumeWords: 150, docxWordsPerPage: 500, seniorMonths: 120, limits: { fresher: 1, normal: 2, senior: 3 },
};
export const CONTACT_POINTS = { email: 4, phone: 4, link: 2 };
