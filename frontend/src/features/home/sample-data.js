// Made-up people. The scores are what our own engine gave these resumes for a "Node.js Developer" job that asks for
// 3 to 5 years, Node.js, Express, PostgreSQL, Git and a B.Tech in Computer Science, and likes Docker, AWS and communication.

/** {part:words} marks the words that earned points in that part. */
export const RESUME = {
  name: 'Meera Nair',
  sections: [
    ['Summary', [['{keywords:Backend} developer with 4 years of experience in payments']]],
    ['Experience', [
      ['{job_title:Node.js Developer}, Kaveri Payments', '{experience:Jan 2024 – Present}'],
      ['Built the refunds service in {hard_skills:Node.js} and {hard_skills:Express}, used by 40 merchants'],
      ['Moved reports to {hard_skills:PostgreSQL} and cut their load time from 9 s to 2 s'],
      ['Reviewed code in {hard_skills:Git} every week and helped two new developers settle in'],
      ['Software Developer, Tapti Software', '{experience:Dec 2022 – Dec 2023}'],
      ['Wrote REST APIs in {hard_skills:Node.js} for the billing team'],
    ]],
    ['Skills', [['{hard_skills:Node.js}, {hard_skills:Express}, {hard_skills:PostgreSQL}, {hard_skills:Git}, {hard_skills:Docker}']]],
    ['Education', [['{education:B.Tech in Computer Science}, Pune Institute of Technology', '2018 – 2022']]],
  ],
};

/** [part, points, most, why] */
export const POINTS = [
  ['hard_skills', 34.4, 40, 'All 4 required skills are used in a job. Docker is only listed. AWS is missing.'],
  ['job_title', 15, 15, 'Same title as the job.'],
  ['experience', 15, 15, '4 years as a developer. The job asks for 3 to 5.'],
  ['education', 10, 10, 'Meets the degree asked for.'],
  ['soft_skills', 0, 10, 'The job asks for communication. The resume never shows it.'],
  ['keywords', 10, 10, 'The job also says “backend”, and so does the resume.'],
];
/** What the job asks for */
export const JOB = { title: 'Node.js Developer', asks: ['3 to 5 years of backend work', 'Node.js, Express, PostgreSQL, Git', 'B.Tech in Computer Science', 'Good to have: Docker, AWS, communication'] };
export const TOTAL = 84;

export const RANKED = [
  { name: 'Arjun Rao', score: 90, missing: 'Nothing', stage: 'interview' },
  { name: 'Meera Nair', score: 84, missing: 'Nothing', stage: 'shortlisted' },
  { name: 'Farah Khan', score: 70, missing: 'PostgreSQL', stage: 'screened' },
  { name: 'Tenzin Dorje', score: 36, missing: 'Express, PostgreSQL', stage: 'applied' },
  { name: 'Pooja Shetty', score: 29, missing: 'Express, Node.js and 1 more', stage: 'applied' },
];
