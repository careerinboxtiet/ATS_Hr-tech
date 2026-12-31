import { words } from '../text/tokens.js';

const map = (groups) => new Map(Object.entries(groups).flatMap(([key, text]) => text.split(',').map((h) => [headingKey(h), key])));

/** "Skills & Tools:", "S K I L L S" and "SKILLS AND TOOLS" compare equal to their dictionary entry. */
export const headingKey = (text) => words(text.replaceAll('&', ' and ')).join('').replace(/^\d+\.?(?=\D)/, '');

/** Resume headings → section (MVP-Tech-Doc §2.6). */
export const HEADINGS = map({
  summary: `Summary, Profile, Professional Summary, Career Objective, Objective, About Me, About, Career Summary, Executive Summary, Profile Summary, Professional Profile, Personal Profile, Personal Statement,
    Career Profile, Summary of Qualifications, Career Overview, Overview, Resume Summary, Introduction, Job Objective, Career Goal, Professional Overview, Experience Summary, Career Highlights`,
  experience: `Experience, Work Experience, Employment History, Professional Experience, Work History, Employment, Career History, Job Experience, Relevant Experience, Industry Experience, Employment Details,
    Work Experiences, Professional Background, Organisational Experience, Organizational Experience, Employment Record, Experience Details, Professional Work Experience, Career Experience, Working Experience, Employment Experience, Sales Experience, Corporate Experience, Professional History, Full Time Experience, Work and Experience`,
  internship: `Internship, Internships, Industrial Training, Internship Experience, Summer Internship, Internships and Training, Internship and Training, Training and Internships, Internship Details, Industrial Experience, Summer Training, Virtual Internships, Articleship, Articleship Experience`,
  projects: `Projects, Academic Projects, Personal Projects, Key Projects, Project, Project Experience, Project Details, Project Work, Projects Undertaken, Major Projects, Major Project, Minor Project, Selected Projects, Side Projects,
    College Projects, Technical Projects, Project Profile, Projects Handled, Live Projects, Projects and Publications, Final Year Project, Professional Projects`,
  education: `Education, Academic Details, Educational Qualification, Academics, Educational Qualifications, Academic Qualification, Academic Qualifications, Qualification, Qualifications, Education and Training, Academic Background, Educational Background,
    Education Details, Educational Details, Academic Profile, Academic Record, Academic Credentials, Education Qualification, Scholastics, Education and Qualifications, Academic History, Education Background, Education and Certifications, Scholastic Record`,
  skills: `Skills, Technical Skills, Key Skills, Core Competencies, Tools and Technologies, Technologies, Tools, Skill Set, Skillset, Skills Summary, Technical Expertise, Areas of Expertise, Expertise, Professional Skills, Computer Skills, IT Skills, Technical Proficiency,
    Competencies, Key Competencies, Core Skills, Skills and Tools, Skills and Expertise, Skills and Abilities, Technical Summary, Programming Languages, Software Skills, Soft Skills, Technology Stack, Tech Stack, Sales Skills, Functional Skills, Key Strengths, Strengths, Software Proficiency,
    Tools and Software, Skills and Technologies, Technical Skill, Skill, Technical Knowledge, Computer Proficiency, Skills and Competencies, Interpersonal Skills, Accounting Skills, Technical Competencies, Other Skills, Personal Skills, Additional Skills, Languages and Tools, Areas of Interest and Skills, Core Expertise, Tools Known, Software Knowledge, Computer Knowledge`,
  certifications: `Certifications, Courses, Licences, Training, Certificates, Licenses, Certification, Licenses and Certifications, Certifications and Courses, Courses and Certifications, Professional Certifications, Trainings, Training and Certifications, Certifications and Training, Trainings Attended, Professional Training,
    Courses Completed, Online Courses, Certification Courses, Certificates and Courses, Professional Qualification, Professional Qualifications, Relevant Coursework, Coursework, Certifications and Licences, Certifications and Licenses, Trainings and Certifications`,
  achievements: `Achievements, Awards, Honours, Accomplishments, Awards and Achievements, Achievements and Awards, Honors, Honors and Awards, Honours and Awards, Key Achievements, Recognition, Awards and Recognition, Rewards and Recognition, Extracurricular Activities, Extra Curricular Activities, Co-curricular Activities, Extra-curricular Activities,
    Activities, Positions of Responsibility, Position of Responsibility, Volunteer Experience, Volunteering, Leadership Experience, Publications, Volunteer Work, Leadership and Activities, Co Curricular and Extra Curricular Activities`,
  personal: `Personal Details, Personal Information, Declaration, Hobbies, Interests, Hobbies and Interests, Personal Dossier, Personal Data, Personal Particulars, Personal Info, Languages Known, Languages, References, Reference, Other Details, Personal, Language Proficiency, Known Languages, Personal Interests, Interests and Hobbies, Language, Strengths and Hobbies, Bio Data`,
  header: `Contact, Contact Details, Contact Information, Contact Me, Contact Info, Get in Touch, Address, Links, Social Links, Profiles, Social, Online Profiles, Find Me Online`,
});

/** Dictionary keys that count as standard headings for Quality. */
export const SECTION_KEYS = ['summary', 'experience', 'internship', 'projects', 'education', 'skills', 'certifications', 'achievements', 'personal'];

/** Job description headings → what a skill below them means. */
export const JD_HEADINGS = map({
  required: `Requirements, Must have, Must haves, Must have skills, Required Skills, Qualifications, Required Qualifications, Key Requirements, Job Requirements, Mandatory Skills, Essential Skills, Skills Required, Skill Required, What you need, What we are looking for,
    Who you are, Basic Qualifications, Minimum Qualifications, Required Skill Set, Key Skills Required, Key Skills, Skills, Technical Skills, Eligibility, Eligibility Criteria, Desired Candidate Profile, Candidate Profile, Required Candidate Profile, Primary Skills, Skills and Qualifications, Requirements and Skills, You have, What you bring, Must have qualifications, Skills and Experience, Required Experience`,
  preferred: `Nice to have, Preferred, Good to have, Bonus, Preferred Skills, Preferred Qualifications, Good to have Skills, Nice to haves, Nice to have Skills, Secondary Skills, Desirable, Desirable Skills, Desired Skills, Bonus Points, Bonus Skills, Added Advantage, Plus, Additional Skills, Optional Skills, Preferred Requirements`,
  other: `Responsibilities, Roles and Responsibilities, Key Responsibilities, Job Description, Job Summary, About the Role, About Us, About the Company, What you will do, The Role, Role, Duties, Job Responsibilities, Benefits, Perks, Perks and Benefits, What we offer, Company Profile, Role Overview, Overview, Your Role, About the Job, Education, Location, Why join us, Role and Responsibilities, Position Summary, Day to Day`,
});
