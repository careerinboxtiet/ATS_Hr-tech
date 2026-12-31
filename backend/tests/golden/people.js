/**
 * Made-up people for the golden resumes. Nobody here exists.
 * {Skill} marks a skill the parser must find; {text:Skill} marks other wording for it. A skill without a mark counts as a wrong find,
 * so these marks are the labels, written before the parser reads the file (12 §6.4).
 * Dates are "YYYY-MM", "YYYY" or "now".
 */
export const people = {
  rahul: {
    name: 'Rahul Verma', title: 'Backend Developer', email: 'rahul.verma@example.com', phone: ['+91 98765 43210', '+919876543210'], city: 'Pune, Maharashtra',
    links: { linkedin: 'linkedin.com/in/rahul-verma-dev', github: 'github.com/rahulverma-dev' },
    summary: 'Backend developer with experience in building payment systems and internal tools for finance companies.',
    jobs: [
      { title: 'Backend Developer', employer: 'Sahyadri Payments Pvt Ltd', place: 'Pune', from: '2024-07', to: 'now', bullets: [
        'Built {REST APIs:REST API} in {Node.js} and {Express} that serve 40,000 users every day', 'Reduced failed payments by 18% by adding retry rules and clear error messages',
        'Moved nightly jobs to {Docker} containers and cut the run time from 5 hours to 90 minutes', 'Wrote {unit tests:Unit Testing} for the refund module'] },
      { title: 'Software Engineer', employer: 'Nilgiri Softworks LLP', place: 'Chennai', from: '2022-01', to: '2024-06', bullets: [
        'Developed an order tracking service in {Java} and {Spring Boot} for 12 warehouse clients', 'Tuned slow {MySQL} queries and halved the page load time', 'Responsible for weekly releases'] }],
    projects: [{ name: 'Expense Splitter', bullets: ['Created a small {React} app that 200 friends use to share trip costs'] }],
    education: [{ degree: 'B.Tech', level: 4, field: 'Computer Science', institute: 'Deccan Institute of Technology, Pune', to: '2021', marks: '8.2 CGPA' }],
    skills: { Languages: ['{JavaScript}', '{Java}', '{SQL}'], Tools: ['{Git}', '{Docker}', '{Postman}', '{PostgreSQL}'] },
  },
  meena: {
    also: ['Sales'], // named by a job title
    name: 'Meena Krishnan', title: 'Sales Executive', email: 'meena.krishnan@example.com', phone: ['098450 12345', '+919845012345'], city: 'Bengaluru, Karnataka',
    links: { linkedin: 'linkedin.com/in/meena-krishnan-sales' },
    summary: 'Sales professional who has met targets in office furniture and business software for five years.',
    jobs: [
      { title: 'Senior Sales Executive', employer: 'Kaveri Office Solutions', place: 'Bengaluru', from: '2023-04', to: 'now', bullets: [
        'Closed 42 deals worth ₹1.8 crore in one year through {cold calling} and referrals', 'Grew repeat orders by 35% through {key account management}', 'Trained 4 new team members on the sales process', 'Kept every lead updated in {Zoho CRM}'] },
      { title: 'Sales Executive', employer: 'Tungabhadra Traders', place: 'Mysuru', from: '2020-06', to: '2023-03', bullets: [
        'Handled {field sales} for 60 dealers in the Mysuru area', 'Achieved 110% of the yearly target of ₹45 lakh', 'Prepared weekly {sales reports:Sales Reporting} in {MS Excel:Microsoft Excel}'] }],
    education: [{ degree: 'B.Com', level: 4, field: 'Commerce', institute: 'Chamundi College', to: '2020', marks: '71%' }],
    skills: { 'Key Skills': ['{Negotiation}', '{Lead Generation}', '{B2B Sales}', '{Communication}', '{MS PowerPoint:Microsoft PowerPoint}'] },
  },
  venkatesh: {
    name: 'Venkatesh', title: 'Accountant', email: 'venkatesh.accounts@example.com', phone: ['9988776655', '+919988776655'], city: 'Hyderabad, Telangana', links: {},
    summary: 'Accountant with eleven years of work in trading and manufacturing companies.',
    jobs: [
      { title: 'Senior Accountant', employer: 'Golconda Foods Private Limited', place: 'Hyderabad', from: '2019-02', to: 'now', bullets: [
        'Filed monthly {GST returns:GST} and {TDS returns:TDS} for 3 group companies', 'Closed the books in 4 days instead of 10 by setting up {Tally Prime} vouchers', 'Handled {accounts payable} for 150 vendors'] },
      { title: 'Accountant', employer: 'Charminar Steel Traders', place: 'Hyderabad', from: '2015-05', to: '2019-01', bullets: [
        'Did {bank reconciliation} for 6 accounts each week', 'Prepared {balance sheet:Financial Reporting} drafts for the yearly {statutory audit:Auditing}'] }],
    education: [{ degree: 'B.Com', level: 4, field: 'Commerce', institute: 'Osmania Commerce College', to: '2015' }],
    certifications: ['{CA Inter:Chartered Accountant} cleared, both groups'],
    skills: { Skills: ['{Tally ERP 9}', '{Income Tax}', '{Payroll}', '{Advanced Excel:Microsoft Excel}'] },
  },
  sneha: {
    name: 'Sneha Patil', title: 'Java Developer Trainee', email: 'sneha.patil@example.com', phone: ['+91-90210-33445', '+919021033445'], city: 'Nagpur, Maharashtra',
    links: { github: 'github.com/snehapatil-codes', linkedin: 'linkedin.com/in/sneha-patil-codes' },
    summary: 'Computer science graduate looking for a first job as a developer.',
    internships: [{ title: 'Software Developer Intern', employer: 'Orange City Infotech', place: 'Nagpur', from: '2026-01', to: '2026-04', bullets: ['Fixed 25 bugs in a billing app written in {Java}', 'Added search to the invoice page with {MySQL}'] }],
    projects: [
      { name: 'Hostel Mess Tracker', bullets: ['Built a web app with {Spring Boot} and {HTML} to plan meals for 180 students'] },
      { name: 'Attendance with QR Codes', bullets: ['Made an {Android:Android Development} app in {Kotlin} for a class of 60'] }],
    education: [{ degree: 'B.E.', level: 4, field: 'Computer Science', institute: 'Vidarbha College of Engineering', to: '2026', marks: '8.6/10' }, { degree: '12th', level: 2, institute: 'Saraswati Vidyalaya', to: '2022', marks: '82%' }],
    skills: { 'Technical Skills': ['{Java}', '{C++}', '{SQL}', '{CSS}', '{Git}'] },
  },
  ramesh: {
    also: ['Sales', 'Territory Management'], // named by a job title
    name: 'K. Ramesh', title: 'Area Sales Manager', email: 'k.ramesh@example.com', phone: ['+91 94440 55667', '+919444055667'], city: 'Chennai, Tamil Nadu', links: { linkedin: 'linkedin.com/in/k-ramesh-asm' },
    summary: 'Sales leader in consumer goods with fourteen years of work with distributors across Tamil Nadu.',
    jobs: [
      { title: 'Area Sales Manager', employer: 'Marina Consumer Products Ltd', place: 'Chennai', from: '2020-04', to: 'now', bullets: [
        'Managed 9 sales officers and 74 distributors with yearly revenue of ₹22 crore', 'Increased sales in small towns by 28% with a new route plan', '{Negotiated:Negotiation} yearly contracts with 5 supermarket chains', 'Launched 3 products and reached 6,000 stores in 4 months'] },
      { title: 'Territory Sales Manager', employer: 'Vaigai Beverages', place: 'Madurai', from: '2016-01', to: '2020-03', bullets: [
        'Opened 11 new dealer points and increased orders by 40%', 'Planned the {sales forecast:Sales Forecasting} for the southern region', 'Trained 6 sales executives'] },
      { title: 'Sales Officer', employer: 'Kurinji Soaps Pvt Ltd', place: 'Coimbatore', from: '2012-06', to: '2015-12', bullets: ['Visited 30 shops a day and collected orders worth ₹3 lakh each week', 'Won the best performer award in 2014'] }],
    education: [{ degree: 'MBA', level: 5, field: 'Marketing', institute: 'Pallava School of Management', to: '2012' }, { degree: 'B.Sc', level: 4, field: 'Mathematics', institute: 'Pallava Arts College', to: '2010' }],
    skills: { 'Core Competencies': ['{Channel Sales}', '{Distributor management:Channel Sales}', '{Team handling:Team Management}', '{Pricing:Pricing Strategy}', '{SAP}'] },
  },
  farah: {
    name: 'Farah Siddiqui', title: 'Data Analyst', email: 'farah.siddiqui@example.com', phone: ['+91 (987) 111-2233', '+919871112233'], city: 'Noida, Uttar Pradesh', links: { linkedin: 'linkedin.com/in/farah-siddiqui-data', portfolio: 'https://farahsiddiqui.dev' },
    summary: 'Data analyst who turns shop and web data into weekly decisions for category teams.',
    jobs: [
      { title: 'Data Analyst', employer: 'Yamuna Retail Labs', place: 'Noida', from: '2023-08', to: 'now', bullets: [
        'Built 14 {Power BI} dashboards that 90 managers open each week', 'Automated a stock report in {Python} with {Pandas} and saved 12 hours a week', 'Ran {A/B tests:A/B Testing} on 5 landing pages and raised sign-ups by 9%'] },
      { title: 'MIS Executive', employer: 'Hindon Logistics', place: 'Ghaziabad', from: '2021-07', to: '2023-07', bullets: ['Prepared daily {MIS reports:MIS Reporting} for 8 warehouses', 'Cleaned customer data in {SQL} and {Excel:Microsoft Excel}'] }],
    education: [{ degree: 'BCA', level: 4, field: 'Computer Science', noField: true, institute: 'Ganga Valley University', to: '2021', marks: '7.9 CGPA' }],
    skills: { Tools: ['{Tableau}', '{SQL}', '{R}', '{Google Sheets}'], Methods: ['{Statistics}', '{Data Visualization}'] },
  },
  arjun: {
    name: 'Arjun Nair', title: 'Full Stack Developer', email: 'arjun.nair@example.com', phone: ['0484-2345678', '+914842345678'], city: 'Kochi, Kerala', links: { github: 'github.com/arjunnair-builds' },
    summary: 'Full stack developer who likes small teams and simple products.',
    jobs: [
      { title: 'Full Stack Developer', employer: 'Backwater Digital Studio', place: 'Kochi', from: '2023-03', to: 'now', bullets: ['Shipped a booking site in {Next.js} and {TypeScript} used by 30 hotels', 'Cut hosting cost by 45% after moving to {AWS}', 'Set up {CI/CD} with {GitHub Actions}'] },
      { title: 'Web Developer', employer: 'Periyar Web Works', place: 'Kochi', from: '2021-09', to: '2023-05', bullets: ['Made 20 {WordPress} sites for local shops', 'Built a stock tool in {PHP} and {Laravel}'] },
      { title: 'Junior Web Developer', employer: 'Malabar Media', place: 'Kozhikode', from: '2020-08', to: '2021-08', bullets: ['Updated 15 client sites each month with {HTML} and {jQuery}'] }],
    education: [{ degree: 'Diploma', level: 3, field: 'Computer Science', institute: 'Government Polytechnic Kalamassery', to: '2020' }],
    skills: { Frontend: ['{React}', '{Tailwind CSS}'], Backend: ['{Node.js}', '{MongoDB}', '{GraphQL}'] },
  },
  divya: {
    name: 'Divya Reddy', title: 'HR Executive', email: 'divya.reddy@example.com', phone: ['+91 91234 56780', '+919123456780'], city: 'Vijayawada, Andhra Pradesh', links: { linkedin: 'linkedin.com/in/divya-reddy-hr' },
    summary: 'HR executive who looks after hiring and staff questions for plants and offices.',
    jobs: [
      { title: 'HR Executive', employer: 'Krishna Agro Industries', place: 'Vijayawada', from: '2022', to: 'now', bullets: ['Hired 85 plant workers and 12 engineers in 2 years', 'Ran {payroll processing:Payroll} for 340 employees', 'Set up a simple {onboarding} plan for new joiners'] },
      { title: 'HR Assistant', employer: 'Amaravati Textiles', place: 'Guntur', from: '2019', to: '2022', bullets: ['Kept leave records for 200 employees in {MS Excel:Microsoft Excel}', 'Organised yearly {performance appraisals:Performance Management}'] }],
    education: [{ degree: 'MBA', level: 5, field: 'Human Resources', institute: 'Andhra Business School', to: '2019' }, { degree: 'BBA', level: 4, institute: 'Krishna Degree College', to: '2017' }],
    skills: { Skills: ['{Recruitment}', '{Employee Engagement}', '{Labour Law}', '{Conflict Resolution}'] },
  },
  imran: {
    also: ['DevOps'], // named by a job title
    name: 'Imran Sheikh', title: 'DevOps Engineer', email: 'imran.sheikh@example.com', phone: ['+919812340987', '+919812340987'], city: 'Indore, Madhya Pradesh', links: { linkedin: 'linkedin.com/in/imran-sheikh-ops', github: 'github.com/imransheikh-ops' },
    summary: 'DevOps engineer who keeps release work boring and safe.',
    jobs: [
      { title: 'DevOps Engineer', employer: 'Narmada Cloud Services', place: 'Indore', from: '2023-01', to: 'now', bullets: ['Runs 6 {Kubernetes} clusters with 99.9% uptime', 'Wrote {Terraform} modules that 5 teams share', 'Reduced release time from 3 days to 40 minutes with {Jenkins}'] },
      { title: 'System Administrator', employer: 'Malwa Infotech', place: 'Indore', from: '2019-10', to: '2022-12', bullets: ['Maintained 80 {Linux} servers and nightly backups', 'Automated user setup with {Ansible} and {shell scripts:Shell Scripting}'] }],
    education: [{ degree: 'B.Sc', level: 4, field: 'Information Technology', institute: 'Malwa Science College', to: '2019' }],
    certifications: ['{AWS Certified Solutions Architect}, 2024'],
    skills: { Tools: ['{Docker}', '{Prometheus}', '{Grafana}', '{Azure:Microsoft Azure}'], Languages: ['{Go}', '{Python}'] },
  },
  lakshmi: {
    name: 'Lakshmi Iyer', title: 'Project Manager', email: 'lakshmi.iyer@example.com', phone: ['+91 80 4123 7788', '+918041237788'], city: 'Bengaluru, Karnataka', links: { linkedin: 'linkedin.com/in/lakshmi-iyer-pm' },
    summary: 'Project manager with fifteen years in software delivery for banks and insurance companies.',
    jobs: [
      { title: 'Senior Project Manager', employer: 'Tejas Banking Software Ltd', place: 'Bengaluru', from: '2018-06', to: 'now', bullets: ['Delivered a core {banking} upgrade for 4 banks with a team of 45', 'Managed a yearly budget of ₹14 crore and finished 6% below plan', 'Introduced {Scrum} in 5 teams and cut late releases from 9 to 1 a year', 'Reports risks to the client board every month'] },
      { title: 'Project Lead', employer: 'Ulsoor Systems', place: 'Bengaluru', from: '2013-02', to: '2018-05', bullets: ['Led 12 engineers on a claims system used by 3,000 agents', 'Reduced open defects by 60% in the first year', 'Planned work in {Jira} and {MS Project:Microsoft Project}'] },
      { title: 'Software Engineer', employer: 'Cubbon Technologies', place: 'Bengaluru', from: '2010-07', to: '2013-01', bullets: ['Developed policy screens in {C#} and {ASP.NET}', 'Fixed 300 production issues in {SQL Server:Microsoft SQL Server}'] }],
    education: [{ degree: 'M.Tech', level: 5, field: 'Computer Science', institute: 'Nandi Institute of Technology', to: '2010' }, { degree: 'B.E.', level: 4, field: 'Electronics and Communication', institute: 'Nandi Institute of Technology', to: '2008' }],
    certifications: ['{PMP}, 2016', '{Certified ScrumMaster}, 2017'],
    skills: { Skills: ['{Project Management}', '{Stakeholder Management}', '{Risk Management}', '{Agile}', '{Leadership}'] },
  },
  gurpreet: {
    name: 'Gurpreet Singh', title: 'Embedded Engineer', email: 'gurpreet.singh@example.com', phone: ['+91-172-4567890', '+911724567890'], city: 'Mohali, Punjab', links: { github: 'github.com/gurpreet-embedded' },
    summary: 'Embedded engineer working on farm pumps and meters.',
    jobs: [
      { title: 'Embedded Engineer', employer: 'Doaba Pumps Pvt Ltd', place: 'Mohali', from: '2022-05', to: 'now', bullets: ['Wrote {firmware:Firmware Development} in {C} and {C++} for 9,000 pump controllers', 'Cut power use by 22% with a new sleep mode', 'Tested boards with {Python} scripts'] },
      { title: 'Hardware Engineer', employer: 'Sutlej Meters', place: 'Ludhiana', from: '2020-07', to: '2022-04', bullets: ['Go to person for 14 field failures in the first year', 'Drew circuit boards for 3 water meters'] }],
    education: [{ degree: 'B.Tech', level: 4, field: 'Electronics and Communication', institute: 'Punjab Valley University', to: '2020' }],
    skills: { Skills: ['{C}', '{MATLAB}', '{IoT}', '{RTOS}', '{R}'] },
  },
  ananya: {
    also: ['Digital Marketing'], // named by a job title
    name: 'Ananya Das', title: 'Digital Marketing Executive', email: 'ananya.das@example.com', phone: ['+91 98300 11223', '+919830011223'], city: 'Kolkata, West Bengal', links: { linkedin: 'linkedin.com/in/ananya-das-marketing', portfolio: 'https://ananyadas.in' },
    summary: 'Marketer who writes, tests and measures campaigns for education brands.',
    jobs: [
      { title: 'Digital Marketing Executive', employer: 'Hooghly Learning Media', place: 'Kolkata', from: '2023-02', to: 'now', bullets: ['Ran {Google Ads} worth ₹6 lakh a month and lowered the cost per lead by 31%', 'Raised organic visits from 20,000 to 75,000 a month through {SEO}', 'Sent {email campaigns:Email Marketing} to 40,000 students with {Mailchimp}'] }],
    internships: [{ title: 'Marketing Intern', employer: 'Howrah Craft House', place: 'Howrah', from: '2022-09', to: '2023-01', bullets: ['Wrote 30 blog posts about handmade goods', 'Made {Canva} posts for 3 festivals'] }],
    education: [{ degree: 'BA', level: 4, field: 'English', institute: 'Hooghly Arts College', to: '2022', marks: '68%' }],
    skills: { Skills: ['{Social Media Marketing}', '{Google Analytics}', '{Copywriting:Content Writing}', '{Canva}'] },
  },
  suresh: {
    also: ['Customer Service'], // named by a job title
    name: 'Suresh Kumar Yadav', title: 'Customer Support Executive', email: 'suresh.yadav@example.com', phone: ['+91 70110 22334', '+917011022334'], city: 'Gurgaon, Haryana', links: {},
    jobs: [{ title: 'Customer Support Executive', employer: 'Aravalli Call Services', place: 'Gurgaon', from: '2025-03', to: 'now', bullets: ['Answers 70 calls a day', 'Solved 95% of tickets in {Freshdesk}'] }],
    education: [{ degree: '12th', level: 2, institute: 'Government Senior Secondary School, Rewari', to: '2023' }],
    skills: { Skills: ['{Communication}', '{Typing:Data Entry}'] },
  },
  kavita: {
    also: ['Quality Assurance'], // named by a job title
    name: 'Kavita Joshi', title: 'QA Engineer', email: 'kavita.joshi@example.com', phone: ['+91 77990 88112', '+917799088112'], city: 'Ahmedabad, Gujarat', links: { linkedin: 'linkedin.com/in/kavita-joshi-qa' },
    summary: 'Test engineer for web and mobile apps in health care.',
    jobs: [
      { title: 'QA Engineer', employer: 'Sabarmati Health Tech', place: 'Ahmedabad', from: '2023-06', to: 'now', bullets: ['Wrote 400 {Selenium} tests that run on every change', 'Found 65 serious bugs before release in the first year', 'Checked APIs with {Postman}'] },
      { title: 'Software Tester', employer: 'Gir Software Services', place: 'Rajkot', from: '2021-01', to: '2023-05', bullets: ['Did {regression testing} for 7 releases', 'Logged issues in {Jira} and {Bugzilla}'] }],
    education: [{ degree: 'MCA', level: 5, institute: 'Saurashtra Technical University', to: '2020' }, { degree: 'B.Sc', level: 4, field: 'Physics', institute: 'Gir Science College', to: '2018' }],
    skills: { Testing: ['{Manual Testing}', '{Automation Testing}', '{Appium}'], Languages: ['{Java}', '{SQL}'] },
  },
  nikhil: {
    name: 'Nikhil Bhat', title: 'Frontend Developer', email: 'nikhil.bhat@example.com', phone: ['+91 96110 44556', '+919611044556'], city: 'Mangaluru, Karnataka', links: { github: 'github.com/nikhilbhat-ui', portfolio: 'https://nikhilbhat.dev' },
    summary: 'Frontend developer who cares about fast pages. {JavaScript} is my main language.',
    jobs: [
      { title: 'Frontend Developer', employer: 'Netravati Apps Private Limited', place: 'Mangaluru', from: '2022-11', to: 'now', bullets: ['Rebuilt the checkout in {React} and {Redux} and lifted sales by 14%', 'Improved the accessibility of 40 screens', 'Reviews code for 5 developers'] },
      { title: 'UI Developer', employer: 'Panambur Designs', place: 'Mangaluru', from: '2021-04', to: '2022-10', bullets: ['Turned 60 {Figma} screens into {HTML} and {SASS}', 'Used {Angular} for an admin panel with 2,000 users'] }],
    education: [{ degree: 'B.E.', level: 4, field: 'Information Technology', institute: 'Coastal Institute of Engineering', to: '2021' }],
    skills: { Skills: ['{TypeScript}', '{Vue.js}', '{Webpack}', '{Jest}', '{CSS}'] },
  },
  pooja: {
    also: ['Invoicing'], // named by a job title
    name: 'Pooja Agarwal', title: 'Accounts Executive', email: 'pooja.agarwal@example.com', phone: ['+91 93500 66778', '+919350066778'], city: 'Jaipur, Rajasthan', links: {},
    summary: 'Accounts executive for jewellery and garment firms.',
    jobs: [
      { title: 'Accounts Executive', employer: 'Amer Gems Pvt Ltd', place: 'Jaipur', from: '2022-08', to: 'now', bullets: ['Posts 250 sales and purchase entries a week in {Tally}', 'Files {GST} returns for 2 firms each month', 'Collected ₹38 lakh of old dues in 6 months'] },
      { title: 'Billing Executive', employer: 'Hawa Garments', place: 'Jaipur', from: '2021-02', to: '2022-07', bullets: ['Made 60 invoices a day', 'Matched stock with bills every month'] }],
    education: [{ degree: 'M.Com', level: 5, field: 'Commerce', institute: 'Rajputana University', to: '2021' }, { degree: 'B.Com', level: 4, field: 'Commerce', institute: 'Rajputana University', to: '2019' }],
    skills: { Skills: ['{Accounts Receivable}', '{Income Tax}', '{QuickBooks}', '{MS Office:Microsoft Office}'] },
  },
  tenzin: {
    also: ['Inside Sales', 'Business Development'], // named by a job title
    name: 'Tenzin Norbu', title: 'Business Development Executive', email: 'tenzin.norbu@example.com', phone: ['+91 95600 77889', '+919560077889'], city: 'Delhi, India', links: { linkedin: 'linkedin.com/in/tenzin-norbu-bd' },
    summary: 'Business development executive for software products in schools and clinics.',
    jobs: [
      { title: 'Business Development Executive', employer: 'Lodhi Learning Software', place: 'Delhi', from: '2024-02', to: 'now', bullets: ['Signed 27 schools and added ₹64 lakh in yearly revenue', 'Gives 10 {product demos:Sales Presentations} a week', 'Finds leads with {LinkedIn Sales Navigator} and {Apollo.io}'] },
      { title: 'Inside Sales Executive', employer: 'Okhla Clinic Systems', place: 'Delhi', from: '2022-10', to: '2024-01', bullets: ['Made 80 {cold calls:Cold Calling} a day and set 12 meetings a week', 'Kept notes in {HubSpot}'] }],
    education: [{ degree: 'BBA', level: 4, field: 'Marketing', institute: 'Yamuna Management Institute', to: '2022' }],
    skills: { Skills: ['{SaaS Sales}', '{Prospecting}', '{Presentation skills:Presentation Skills}', '{CRM}'] },
  },
  zoya: {
    also: ['UI/UX Design', 'Graphic Design'], // named by a job title
    name: 'Zoya Khan', title: 'UI/UX Designer', email: 'zoya.khan@example.com', phone: ['+91 99300 88990', '+919930088990'], city: 'Mumbai, Maharashtra', links: { portfolio: 'https://zoyakhan.design', linkedin: 'linkedin.com/in/zoya-khan-design' },
    summary: 'Designer of simple phone apps for first-time internet users.',
    jobs: [
      { title: 'UI/UX Designer', employer: 'Bandra Pixel Studio', place: 'Mumbai', from: '2023-09', to: 'now', bullets: ['Designed a loan app used by 1.2 lakh farmers', 'Ran {user research} with 48 people in 6 villages', 'Made {wireframes:Wireframing} and prototypes in {Figma}'] },
      { title: 'Graphic Designer', employer: 'Colaba Print House', place: 'Mumbai', from: '2022-01', to: '2023-08', bullets: ['Designed 90 posters and 12 books', 'Worked in {Photoshop:Adobe Photoshop} and {Illustrator:Adobe Illustrator}'] }],
    education: [{ degree: 'B.Des', level: 4, field: 'Design', institute: 'Sahyadri School of Design', to: '2021' }],
    skills: { Skills: ['{Design Systems}', '{Typography}', '{Adobe XD}', '{Creativity}'] },
  },
};
