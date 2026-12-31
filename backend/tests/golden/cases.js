/**
 * The 60 golden resumes: a person, a layout and what makes the file difficult (12 §6.3).
 * `change` edits a copy of the person. Every third case is held out: its accuracy is reported only as totals.
 */
const HOME_ADDRESS = 'Flat 12, Lake View Road';
const months = (dates) => (p) => { p.dates = dates; };
const addSkill = (...skills) => (p) => { p.skills = { ...p.skills, More: skills }; };
const all = (...changes) => (p) => changes.forEach((c) => c(p));

/** Fake 12-digit numbers. The first two pass the Aadhaar checksum (made with the Verhoeff formula), the third does not. */
export const FAKE_IDS = { aadhaar: ['2345 6789 0124', '9999 8888 7779'], notAadhaar: '2345 6789 0125', pan: 'ABCPK1234F' };

export const cases = [
  // Single column, dates on the right
  ['rahul', 'right', ['dates_right', 'present_words']],
  ['meena', 'right', ['dates_right', 'sales_role', 'phone_formats']],
  ['farah', 'right', ['dates_right', 'phone_formats', 'needs_context', 'links_behind_words'], (p) => { p.linkWords = true; }],
  ['arjun', 'right', ['dates_right', 'overlapping_jobs', 'phone_formats']],
  ['gurpreet', 'right', ['dates_right', 'needs_context']],
  ['tenzin', 'right', ['dates_right', 'sales_role', 'present_words'], months('till')],
  ['pooja', 'right', ['dates_right', 'accounts_role', 'present_words'], months('slash')],
  // Sidebars
  ['rahul', 'sidebar', ['two_columns']],
  ['farah', 'sidebar', ['two_columns', 'needs_context']],
  ['imran', 'sidebar', ['two_columns', 'needs_context', 'links_behind_words'], (p) => { p.linkWords = true; }],
  ['divya', 'sidebar', ['two_columns', 'years_only']],
  ['kavita', 'sidebarRight', ['two_columns']],
  ['nikhil', 'sidebarRight', ['two_columns', 'java_javascript']],
  ['meena', 'sidebarRight', ['two_columns', 'sales_role']],
  ['zoya', 'canva', ['two_columns', 'canva_style']],
  ['ananya', 'canva', ['two_columns', 'canva_style', 'internship_in_experience'], (p) => { p.jobs.push(...p.internships); p.internships = []; }],
  ['arjun', 'canva', ['two_columns', 'canva_style', 'overlapping_jobs']],
  ['sneha', 'canva', ['two_columns', 'canva_style', 'fresher']],
  // Tables
  ['sneha', 'table', ['tables', 'fresher']],
  ['kavita', 'table', ['tables']],
  ['venkatesh', 'table', ['tables', 'accounts_role', 'single_name']],
  ['pooja', 'table', ['tables', 'accounts_role']],
  // Plain one-line entries
  ['rahul', 'inline', ['java_javascript'], months('long')],
  ['venkatesh', 'inline', ['single_name', 'accounts_role', 'long_career']],
  ['ramesh', 'inline', ['initials_name', 'sales_role', 'long_career'], months('quote')],
  ['divya', 'inline', ['years_only']],
  ['suresh', 'inline', ['very_short']],
  ['nikhil', 'inline', ['java_javascript'], (p) => { p.skills = { Skills: ['{TypeScript}', '{Vue.js}', '{Webpack}', '{Java}'] }; }],
  ['lakshmi', 'inline', ['long_career'], (p) => { p.repeat = 5; }],
  // Dates below the title
  ['imran', 'stacked', ['present_words'], months('now')],
  ['zoya', 'stacked', ['links_behind_words'], (p) => { p.linkWords = true; }],
  ['tenzin', 'stacked', ['sales_role']],
  // Experience details
  ['sneha', 'right', ['fresher', 'internship_in_experience'], (p) => { p.jobs = p.internships; p.internships = []; }],
  ['kavita', 'right', ['internship_in_experience', 'dates_right'], (p) => { p.jobs.push({ title: 'Testing Intern', employer: 'Gir Software Services', place: 'Rajkot', from: '2020-07', to: '2020-12', bullets: ['Wrote 40 {test cases:Test Cases} for a school app'] }); }],
  ['ramesh', 'right', ['overlapping_jobs', 'initials_name'], (p) => { p.jobs[1].to = '2020-08'; }],
  ['divya', 'right', ['years_only'], (p) => { p.jobs.push({ title: 'Office Assistant', employer: 'Guntur Mills', place: 'Guntur', from: '2017', to: '2017', bullets: ['Filed 40 letters a day'] }); }],
  // Skills that are easy to get wrong
  ['farah', 'inline', ['typos'], addSkill('{Tablaeu:Tableau}', '{Postgressql:PostgreSQL}', '{Kuberntes:Kubernetes}', 'Panda bears', 'Expresso')],
  ['imran', 'right', ['typos'], addSkill('{Prometeus:Prometheus}', '{Terrafrom:Terraform}', 'Dockers trousers')],
  ['arjun', 'stacked', ['typos', 'negation'], (p) => { p.skills = { ...p.skills, More: ['{Javascirpt:JavaScript}', '{Wordpres:WordPress}'] }; p.summary += ' No experience in Azure. Willing to learn Docker.'; }],
  ['nikhil', 'right', ['negation'], (p) => { p.summary += ' Not familiar with Python yet and eager to learn Kotlin.'; }],
  ['suresh', 'right', ['negation', 'very_short'], (p) => { p.skills.Skills.push('Want to learn SAP'); }],
  ['gurpreet', 'sidebar', ['needs_context', 'two_columns']],
  // Identity numbers, hidden text
  ['pooja', 'inline', ['id_numbers', 'accounts_role'], (p) => { p.personal = [`Aadhaar: ${FAKE_IDS.aadhaar[0]}`, `PAN: ${FAKE_IDS.pan}`, `Address: ${HOME_ADDRESS}`]; }],
  ['venkatesh', 'right', ['id_numbers', 'single_name'], (p) => { p.personal = [`Aadhaar No ${FAKE_IDS.aadhaar[1]}`, `Customer ID ${FAKE_IDS.notAadhaar}`]; }],
  ['suresh', 'stacked', ['id_numbers', 'very_short'], (p) => { p.personal = [`PAN ${FAKE_IDS.pan}`, 'Father: Mahesh Yadav', 'Gender: Male', 'Date of Birth: 12/03/2004']; }],
  ['rahul', 'hidden', ['hidden_text'], (p) => { p.hidden = 'Kubernetes Terraform Machine Learning Salesforce'; p.hiddenHow = 'white'; }],
  ['kavita', 'hidden', ['hidden_text'], (p) => { p.hidden = 'Kubernetes Terraform Tableau'; p.hiddenHow = 'tiny'; }],
  ['tenzin', 'hidden', ['hidden_text'], (p) => { p.hidden = 'Kubernetes Terraform Tableau'; p.hiddenHow = 'white'; }],
  // Headings
  ['farah', 'stacked', ['nonstandard_headings'], (p) => { p.headings = { experience: 'WORK HISTORY', skills: 'WHAT I KNOW WELL', education: 'ACADEMIC BACKGROUND' }; p.unknownHeading = 'skills'; }],
  ['zoya', 'right', ['nonstandard_headings'], (p) => { p.headings = { experience: 'EMPLOYMENT HISTORY', skills: 'CORE COMPETENCIES', education: 'ACADEMICS', summary: 'ABOUT ME' }; }],
  ['ananya', 'right', ['nonstandard_headings', 'internship_in_experience'], (p) => { p.headings = { experience: 'Career History', skills: 'Tools & Technologies', education: 'Educational Qualification', summary: 'Profile' }; p.jobs.push(...p.internships); p.internships = []; }],
  // Length
  ['lakshmi', 'right', ['too_long', 'long_career'], (p) => { p.repeat = 14; }],
  ['ramesh', 'sidebar', ['too_long', 'two_columns', 'initials_name'], (p) => { p.repeat = 16; }],
  ['lakshmi', 'stacked', ['too_long'], (p) => { p.repeat = 15; }],
  // Word files
  ['rahul', 'docx', ['docx_lists', 'contact_in_header'], (p) => { p.contactInHeader = true; }],
  ['meena', 'docx', ['docx_lists', 'contact_in_header', 'sales_role'], (p) => { p.contactInHeader = true; }],
  ['pooja', 'docx', ['docx_lists', 'tables'], (p) => { p.tableEducation = true; }],
  ['sneha', 'docx', ['docx_lists', 'fresher', 'contact_in_header'], (p) => { p.contactInHeader = true; }],
  ['arjun', 'docx', ['docx_lists', 'overlapping_jobs', 'links_behind_words'], (p) => { p.linkWords = true; }],
  // Pictures of text, and files that cannot be read
  ['kavita', 'ocr', ['ocr_layer']], ['rahul', 'ocr', ['ocr_layer']], ['divya', 'ocr', ['ocr_layer', 'years_only']],
  ['rahul', 'scan', ['scanned']], ['meena', 'scan', ['scanned']], ['zoya', 'scan', ['scanned']],
  ['rahul', 'locked', ['locked']], ['farah', 'locked', ['locked']], ['pooja', 'locked', ['locked']],
  ['meena', 'damaged', ['damaged']], ['imran', 'damaged', ['damaged']], ['ananya', 'damaged', ['damaged']],
].map(([person, layout, tags, change], i) => ({
  id: `${String(i + 1).padStart(2, '0')}-${person}-${layout}`, person, layout, tags, change: change ? all(change) : undefined, split: (i + Math.floor(i / 3)) % 3 === 2 ? 'holdout' : 'tune',
}));
