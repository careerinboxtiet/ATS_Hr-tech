import { compare, tokenize } from '../text/tokens.js';

/** Degree → level (MVP-Tech-Doc §2.7). `*` marks short forms that are also ordinary words or names: they need capitals and an institute or year on the line. */
const DEGREES = [
  [1, '10th', '10th, Class 10, Class X, Xth, SSC, SSLC, Matriculation, Matric, Secondary School, High School, Std X, Tenth, Secondary Education, 10th Standard, 10th Std, Madhyamik'],
  [2, '12th', '12th, Class 12, Class XII, XIIth, HSC, Intermediate, Higher Secondary, Senior Secondary, PUC, Plus Two, 10+2, Std XII, Twelfth, Pre University, Higher Secondary Certificate, 12th Standard, 12th Std, Higher Secondary Education, Senior Secondary Education'],
  [3, 'Diploma', 'Diploma, Polytechnic, Polytechnic Diploma, ITI, Advanced Diploma'],
  [4, 'B.Tech', 'B.Tech, BTech, B Tech, Bachelor of Technology, Bachelors of Technology, B.Tech (Hons)'],
  [4, 'B.E.', 'B.E, BE*, B E*, Bachelor of Engineering, Bachelors of Engineering'],
  [4, 'B.Sc', 'B.Sc, BSc, B Sc, Bachelor of Science, Bachelors of Science, BS*, B.S'],
  [4, 'B.Com', 'B.Com, BCom, B Com, Bachelor of Commerce, Bachelors of Commerce'],
  [4, 'BA', 'B.A, BA*, Bachelor of Arts, Bachelors of Arts'],
  [4, 'BCA', 'BCA, B.C.A, Bachelor of Computer Applications, Bachelors of Computer Applications, Bachelor of Computer Application'],
  [4, 'BBA', 'BBA, B.B.A, BBM, BMS, Bachelor of Business Administration, Bachelors of Business Administration, Bachelor of Management Studies'],
  [4, 'B.Des', 'B.Des, BDes, Bachelor of Design'],
  [4, 'B.Pharm', 'B.Pharm, BPharm, B.Pharma, Bachelor of Pharmacy'],
  [4, 'B.Arch', 'B.Arch, BArch, Bachelor of Architecture'],
  [4, 'B.Ed', 'B.Ed, BEd, Bachelor of Education'],
  [4, 'LLB', 'LLB, L.L.B, BA LLB, Bachelor of Laws, Bachelor of Law'],
  [4, 'MBBS', 'MBBS, BDS, BAMS, BHMS'],
  [4, 'BHM', 'BHM, Bachelor of Hotel Management'],
  [4, "Bachelor's degree", "Bachelor's degree, Bachelors degree, Bachelor degree, Bachelor's, Bachelors, Graduation, Graduate degree, Undergraduate degree, Any graduate, Graduate in, Bachelor"],
  [5, 'M.Tech', 'M.Tech, MTech, M Tech, Master of Technology, Masters of Technology'],
  [5, 'M.E.', 'M.E, ME*, Master of Engineering'],
  [5, 'M.Sc', 'M.Sc, MSc, M Sc, Master of Science, Masters of Science, MS*, M.S'],
  [5, 'M.Com', 'M.Com, MCom, M Com, Master of Commerce, Masters of Commerce'],
  [5, 'MA', 'M.A, MA*, Master of Arts, Masters of Arts'],
  [5, 'MCA', 'MCA, M.C.A, Master of Computer Applications, Masters of Computer Applications, Master of Computer Application'],
  [5, 'MBA', 'MBA, M.B.A, Master of Business Administration, Masters of Business Administration, Masters in Business Administration, Executive MBA'],
  [5, 'PGDM', 'PGDM, PGDBM, PGDBA, PGPM, Post Graduate Diploma, Postgraduate Diploma, PG Diploma, Post Graduate Diploma in Management, PGP'],
  [5, 'LLM', 'LLM*, Master of Laws'],
  [5, "Master's degree", "Master's degree, Masters degree, Master degree, Master's, Post Graduation, Postgraduate degree, Post Graduate, Postgraduate, Postgraduation"],
  [6, 'PhD', 'PhD, Ph.D, Doctorate, Doctor of Philosophy, D.Phil'],
];

/** Canonical field → aliases. Longest alias wins. */
const FIELDS = {
  'Computer Science': 'computer science and engineering, computer science engineering, computer science & engineering, computer science, computer engineering, cse, cs, comp sci, computers, computer applications, computer application, software engineering, cs/it',
  'Information Technology': 'information technology, information systems, it, information science, computer science and it, ise',
  'Artificial Intelligence': 'artificial intelligence and machine learning, artificial intelligence, ai and ml, aiml, ai & ds, artificial intelligence and data science',
  'Data Science': 'data science, data analytics, business analytics, big data analytics',
  'Electronics and Communication': 'electronics and communication engineering, electronics and communication, electronics & communication engineering, electronics & communication, ece, entc, extc, e&tc, electronics and telecommunication, electronics & telecommunication, electronics',
  'Electrical Engineering': 'electrical and electronics engineering, electrical & electronics engineering, electrical and electronics, electrical engineering, electrical, eee',
  'Mechanical Engineering': 'mechanical engineering, mechanical, mech, production engineering, automobile engineering, automobile, industrial engineering',
  'Civil Engineering': 'civil engineering, civil, construction engineering',
  'Chemical Engineering': 'chemical engineering, chemical',
  Biotechnology: 'biotechnology, biotech, microbiology, life sciences, biology',
  Commerce: 'commerce, accounting and finance, accounting & finance, accounts, accountancy, accounting, banking and finance, taxation, corporate secretaryship',
  Finance: 'finance, financial management, finance and marketing, banking',
  Marketing: 'marketing, marketing management, sales and marketing, sales & marketing, digital marketing',
  'Human Resources': 'human resources, human resource management, human resource, hr, hr management, personnel management',
  'Business Administration': 'business administration, business management, management, management studies, general management, international business, operations, operations management, supply chain management',
  Economics: 'economics, applied economics, business economics',
  Mathematics: 'mathematics, maths, math, applied mathematics',
  Statistics: 'statistics, applied statistics',
  Physics: 'physics, applied physics',
  Chemistry: 'chemistry, organic chemistry',
  Science: 'science, pcm, pcb, physics chemistry maths, non-medical',
  Arts: 'arts, humanities, history, political science, sociology, psychology, geography, philosophy',
  English: 'english, english literature, literature, mass communication, journalism, journalism and mass communication',
  Law: 'law, corporate law',
  Design: 'design, graphic design, fashion design, communication design, interaction design, visual communication, fine arts',
  Pharmacy: 'pharmacy, pharmaceutical sciences, pharmaceutics',
  'Hotel Management': 'hotel management, hospitality, hospitality management',
  Education: 'education, teaching',
};
export const FIELD_NAMES = Object.keys(FIELDS);
export const DEGREE_LEVELS = { 1: '10th', 2: '12th', 3: 'Diploma', 4: "Bachelor's degree", 5: "Master's degree", 6: 'PhD' };

const key = (text) => tokenize(text).map((t) => t.t.replaceAll('.', '')).join(' ');
const longestFirst = (list) => list.toSorted((a, b) => b.tokens.length - a.tokens.length || compare(a.key, b.key));

const degreeAliases = longestFirst(DEGREES.flatMap(([level, name, aliases]) => aliases.split(', ').map((a) => {
  const alias = key(a.replace('*', ''));
  return { key: alias, tokens: alias.split(' '), level, name, short: a.endsWith('*') };
})));
const fieldAliases = longestFirst(Object.entries(FIELDS).flatMap(([name, aliases]) => aliases.split(', ').map((a) => ({ key: key(a), tokens: key(a).split(' '), name }))));

const sameTokens = (tokens, i, wanted) => wanted.every((w, j) => tokens[i + j] && tokens[i + j].t.replaceAll('.', '') === w);

/** Every degree named in the text, in order, without overlaps. `isPlausible(token)` decides about short forms such as BE and MA. */
export function findDegrees(tokens, isPlausible) {
  const found = [];
  for (let i = 0; i < tokens.length; i++) {
    const alias = degreeAliases.find((a) => sameTokens(tokens, i, a.tokens)
      && (!a.short || (tokens[i].raw === tokens[i].raw.toUpperCase() && isPlausible(tokens[i]))));
    if (!alias) continue;
    const end = i + alias.tokens.length - 1;
    found.push({ level: alias.level, name: alias.name, start: tokens[i].start, end: tokens[end].end, next: end + 1 });
    i = end;
  }
  return found;
}

/** Field of study named in the tokens. Two-letter forms such as IT and CS must be written in capitals. */
export function findField(tokens) {
  for (let i = 0; i < tokens.length; i++) {
    const alias = fieldAliases.find((a) => sameTokens(tokens, i, a.tokens)
      && (a.key.length > 2 || tokens[i].raw === tokens[i].raw.toUpperCase()));
    if (alias) return { name: alias.name, start: tokens[i].start, end: tokens[i + alias.tokens.length - 1].end };
  }
  return null;
}
