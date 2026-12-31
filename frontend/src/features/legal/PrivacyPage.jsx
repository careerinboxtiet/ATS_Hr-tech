import { Link } from 'react-router';
import { PageTitle } from '../../components/PageTitle.jsx';
import { NOTICE_VERSION } from '../../lib/constants.js';

/** The privacy notice people agree to when they apply. When this text changes, NOTICE_VERSION changes with it, here and in the backend. */
export const PrivacyPage = () => (
  <>
    <div className="intro"><PageTitle>Privacy notice</PageTitle><p>Version {NOTICE_VERSION}</p></div>
    <article className="prose">
      <h2>What we store</h2>
      <p>Your name, email and phone, the resumes you upload, what we read from them, the job descriptions you check them against, and your scores. When you apply, also your answers, like your notice period and salary.</p>
      <h2>Who sees it</h2>
      <p>Nobody until you apply. Then that company gets its own copy of your resume, your answers and your score for that job. Other companies never see it, and we do not sell or share it.</p>
      <p>The people who run ATS Score Finder can open one application at a time, for example when a company reports a problem. They must write down why, and the company can see that they did.</p>
      <h2>How the score works</h2>
      <p>Fixed rules compare your resume with the job: skills, job title, experience, education and keywords. The rules never look at your name, age, gender, address or photo. People decide who is invited, not the score. You can see your own score and what it is made of.</p>
      <h2>If a company added you</h2>
      <p>Companies can upload resumes they already have. They tell you by email that they hold your details, and you can ask them to erase them.</p>
      <h2>How long it is kept</h2>
      <p>When a company turns you down, or you withdraw, your application is erased after the time that company has set. Deleting your account hides everything at once, and the rest is erased when those times are over.</p>
      <h2>What you can do</h2>
      <p>In your <Link to="/me/profile?section=privacy">profile</Link> you can download everything we store about you, take back your consent for a job, and delete your account. You can correct your details there at any time.</p>
    </article>
  </>
);
