/** The engine's whole surface. Everything here is pure: no clock, network, files or database (08 §1). */
export { DEGREE_LEVELS, FIELD_NAMES } from './config/degrees.js';
export { DEFAULT_JD_WEIGHTS } from './config/scoring.js';
export { parseJd } from './jd/parse.js';
export { blank } from './parser/clean.js';
export { monthsOf, totalMonths } from './parser/dates.js';
export { isFresherResume, parseResume, rereadSkills, studySpansOf } from './parser/index.js';
export { buildScoreInput, relatedMonths } from './scoring/build-input.js';
export { inputHash } from './scoring/input.js';
export { scoreJdMatch } from './scoring/jd-match.js';
export { scoreQuality } from './scoring/quality.js';
export { findTitle, prepareReference } from './text/match.js';
export { normalize, tokenize } from './text/tokens.js';
export { ENGINE_VERSION, PARSER_VERSION } from './version.js';
