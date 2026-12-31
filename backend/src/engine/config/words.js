const list = (text) => text.trim().split(/\s*[,\n]\s*/).filter(Boolean);
const set = (text) => new Set(list(text));

export const STOP_WORDS = set(`a, an, and, are, as, at, be, been, by, can, for, from, has, have, he, her, his, i, in, into, is, it,
  its, me, my, of, on, or, our, she, so, such, that, the, their, them, they, this, to, up, us, was, we, were, will, with, you, your,
  using, used, use, etc, via, per, also, all, any, both, each, more, most, other, some, than, then, these, those, who, which, while`);

/** Common job advert words that say nothing about the job. Only for picking JD keywords. */
export const JD_FILLER = set(`app, apps, code, equivalent, handles, handling, ability, able, about, across, additional, apply, applicant, applicants, based, benefits, best, bonus, build, building,
  bring, business, candidate, candidates, career, client, clients, collaborate, communicate, communication, company, competitive, concepts, create, creating,
  culture, customer, customers, daily, day, days, degree, deliver, delivering, demonstrated, description, design, designing, desirable, develop, developing, development,
  drive, dynamic, effective, employee, employees, employer, engineering, ensure, environment, equal, essential, excellent, existing, experience, experienced,
  familiar, familiarity, field, fast, find, flexible, focus, following, full, function, good, great, grow, growing, growth, hands, handle, help, high, highly, hiring, ideal,
  immediate, improve, include, includes, including, individual, industry, information, innovative, insurance, job, join, joining, key, knowledge, know, lakh, latest, lead,
  leading, learn, learning, level, like, location, looking, maintain, maintaining, make, manage, management, mandatory, manner, meet, member, members, minimum,
  month, months, must, need, needed, needs, new, nice, not, opportunity, opportunities, organization, paced, package, part, passion, passionate, people, perform, person, plus, position,
  practices, preferable, preferably, preferred, problem, process, processes, product, products, professional, proficiency, proficient, provide, providing, qualification,
  qualifications, quality, related, relevant, require, required, requirement, requirements, responsibilities, responsibility, responsible, right, role, roles, salary, self, senior, service, services,
  shift, should, skill, skills, solid, solution, solutions, solving, starting, strong, support, supporting, systems, take, talented, team, teams, technical,
  technologies, technology, time, tools, understand, understanding, university, various, verbal, want, well, what, where, when, within, without, work, working, would, write, writing, written, year, years, yrs`);

export const STRONG_VERBS = set(`accelerated, accomplished, achieved, acquired, adapted, administered, advised, analysed, analyzed, architected, arranged, assembled,
  assessed, audited, authored, automated, averted, balanced, boosted, budgeted, built, captured, championed, closed, coached, coded, collaborated, collected, completed,
  compiled, composed, conceived, conducted, configured, consolidated, constructed, contributed, converted, coordinated, crafted, created, cultivated, cut, debugged, decreased,
  defined, delivered, deployed, designed, devised, developed, diagnosed, directed, documented, doubled, drafted, drove, earned, eliminated, enabled, engineered, enhanced,
  ensured, established, evaluated, exceeded, executed, expanded, expedited, facilitated, finalised, finalized, fixed, forecasted, formulated, founded, gained, generated,
  grew, guided, halved, handled, headed, hired, identified, implemented, improved, increased, initiated, innovated, installed, integrated, introduced, investigated,
  launched, led, leveraged, maintained, managed, mapped, maximised, maximized, mentored, met, migrated, minimised, minimized, modelled, modernised, modernized, monitored, negotiated, onboarded, operated,
  optimised, optimized, orchestrated, organised, organized, overhauled, oversaw, owned, partnered, performed, pioneered, planned, prepared, presented, prevented, processed,
  produced, programmed, promoted, proposed, prospected, prototyped, published, raised, reached, rebuilt, recovered, recruited, redesigned, reduced, refactored, reorganised, reorganized, replaced,
  reported, resolved, restructured, revamped, reviewed, rewrote, saved, scaled, scheduled, scripted, secured, served, set, shipped, simplified, slashed, sold, solved, spearheaded, standardised, standardized,
  started, steered, streamlined, strengthened, supervised, surpassed, taught, tested, tracked, trained, transformed, translated, tripled, troubleshot, turned, uncovered, unified, updated, upgraded, validated,
  won, wrote`);

export const WEAK_STARTS = list('responsible for, worked on, worked with, worked as, helped, involved in, duties included, tasked with, assisted, participated in, part of, was responsible for');

/** Result units (08 §6.2). The short ones count only right after the number: "10k", "3x". */
export const RESULT_UNITS = set(`%, percent, percentage, ₹, rs, inr, $, usd, lakh, lakhs, lac, lacs, crore, crores, cr, million, billion, users, customers, clients, hours, hrs, minutes, days, weeks, orders,
  leads, deals, revenue, sales, members, people, projects, stores, accounts, engineers, developers, students, employees, tickets, requests, transactions, downloads, visitors, calls, reports, candidates, vendors, bps`);
export const RESULT_UNITS_NEXT = set('k, m, x, cr, l');
export const NUMBER_WORDS = set('one, two, three, four, five, six, seven, eight, nine, ten');

export const NEGATIONS = list(`no experience in, no experience with, no prior experience, no knowledge of, no hands on, not familiar with, not worked on, not worked with, willing to learn, want to learn,
  eager to learn, keen to learn, plan to learn, planning to learn, looking to learn, wish to learn, interested in learning, yet to learn, currently learning, beginner in`);

/** Longest first. A stem keeps at least 4 letters. */
export const STEM_SUFFIXES = ['ations', 'ation', 'ating', 'ments', 'ings', 'ions', 'ment', 'ing', 'ion', 'ed', 'es', 's'];

export const SENIORITY = set('senior, sr, junior, jr, lead, principal, associate, trainee, intern, internship, i, ii, iii, iv, head, chief, staff, executive');

export const COMPANY_SUFFIX = /\b(pvt|private limited|ltd|limited|llp|llc|inc|corp|corporation|gmbh|plc|technologies|technology|solutions|services|labs|systems|software|consulting|consultancy|consultants|industries|enterprises|group|bank|infotech|global|studios?|media|motors|hospital|foundation|agency|associates|traders|ventures|networks|digital|retail|finserv|pharma)\b/i;
export const INSTITUTE = /\b(college|university|institute|instt|school|iit|nit|iiit|iiit?m|iim|bits|vidyalaya|vidyapeeth|academy|polytechnic|campus|vidya|mahavidyalaya|vishwavidyalaya|vishwavidyapeeth)\b/i;

export const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
