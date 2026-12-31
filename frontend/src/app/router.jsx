import { createBrowserRouter, Navigate, Outlet, ScrollRestoration } from 'react-router';
import { ErrorState, NoAccess, Skeleton } from '../components/states.jsx';
import { AcceptInvitePage } from '../features/auth/AcceptInvitePage.jsx';
import { ForgotPasswordPage } from '../features/auth/ForgotPasswordPage.jsx';
import { LoginPage } from '../features/auth/LoginPage.jsx';
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage.jsx';
import { SignupPage } from '../features/auth/SignupPage.jsx';
import { VerifyEmailPage } from '../features/auth/VerifyEmailPage.jsx';
import { JobPage } from '../features/jobs/JobPage.jsx';
import { JobsPage } from '../features/jobs/JobsPage.jsx';
import { CreditsPage } from '../features/legal/CreditsPage.jsx';
import { PrivacyPage } from '../features/legal/PrivacyPage.jsx';
import { STAFF_ROLES } from '../lib/constants.js';
import { LoggedOutOnly, RequireRole, RootRedirect } from './guards.jsx';
import { FocusLayout } from './layouts/FocusLayout.jsx';
import { PageLayout } from './layouts/PageLayout.jsx';

const crashed = <PageLayout><ErrorState error={{ message: 'Something went wrong on this page.' }} onRetry={() => window.location.reload()} /></PageLayout>;

/** Loaded when someone first goes there. A candidate never downloads the screens of HR, and the other way round. */
const page = (load, name) => async () => ({ Component: (await load())[name] });

export const router = createBrowserRouter([
  {
    // Back returns to the same place in a long list. The restoring waits for nothing: lists come from the cache.
    element: <><Outlet /><ScrollRestoration /></>,
    errorElement: crashed,
    HydrateFallback: Skeleton,
    children: [
      {
        element: <FocusLayout />,
        children: [
          {
            element: <LoggedOutOnly />,
            children: [
              { path: '/login', element: <LoginPage /> },
              { path: '/signup', element: <SignupPage /> },
              { path: '/forgot-password', element: <ForgotPasswordPage /> },
            ],
          },
          { path: '/verify-email', element: <VerifyEmailPage /> },
          { path: '/reset-password', element: <ResetPasswordPage /> },
          { path: '/accept-invite', element: <AcceptInvitePage /> },
        ],
      },
      {
        element: <RequireRole roles={['candidate']} />,
        children: [{ element: <FocusLayout wide />, children: [{ path: '/jobs/:slug/apply', lazy: page(() => import('../features/apply/ApplyPage.jsx'), 'ApplyPage') }, { path: '/jobs/:slug/apply/sent', lazy: page(() => import('../features/apply/SentPage.jsx'), 'SentPage') }] }],
      },
      {
        element: <RequireRole roles={STAFF_ROLES} />,
        children: [{ lazy: page(() => import('./layouts/WorkLayout.jsx'), 'WorkLayout'), children: [
          { path: '/app', lazy: page(() => import('../features/dashboard/DashboardPage.jsx'), 'DashboardPage') },
          { path: '/app/campaigns', lazy: page(() => import('../features/campaigns/CampaignsPage.jsx'), 'CampaignsPage') },
          { path: '/app/campaigns/new', lazy: page(() => import('../features/campaigns/NewCampaignPage.jsx'), 'NewCampaignPage') },
          { path: '/app/campaigns/:id/edit', lazy: page(() => import('../features/campaigns/EditCampaignPage.jsx'), 'EditCampaignPage') },
          { path: '/app/campaigns/:id/uploads/new', lazy: page(() => import('../features/uploads/NewUploadPage.jsx'), 'NewUploadPage') },
          { path: '/app/uploads/:uploadId', lazy: page(() => import('../features/uploads/UploadPage.jsx'), 'UploadPage') },
          { path: '/app/campaigns/:id', lazy: page(() => import('../features/campaigns/CampaignLayout.jsx'), 'CampaignLayout'), children: [
            { index: true, element: <Navigate replace to="candidates" /> },
            { path: 'candidates', lazy: page(() => import('../features/candidates/RankedListPage.jsx'), 'RankedListPage') },
            { path: 'board', lazy: page(() => import('../features/candidates/BoardPage.jsx'), 'BoardPage') },
            { path: 'needs-attention', lazy: page(() => import('../features/uploads/NeedsAttentionPage.jsx'), 'NeedsAttentionPage') },
            { path: 'details', lazy: page(() => import('../features/campaigns/CampaignDetailsPage.jsx'), 'CampaignDetailsPage') },
          ] },
          { path: '/app/applications/:id', lazy: page(() => import('../features/candidates/CandidatePage.jsx'), 'CandidatePage') },
          { path: '/app/tasks', lazy: page(() => import('../features/tasks/TasksPage.jsx'), 'TasksPage') },
          { element: <RequireRole roles={['superadmin', 'head_hr']} />, children: [{ path: '/app/team', lazy: page(() => import('../features/team/TeamPage.jsx'), 'TeamPage') }] },
          { element: <RequireRole roles={['superadmin']} />, children: [
            { path: '/app/candidates', lazy: page(() => import('../features/candidates/AllCandidatesPage.jsx'), 'AllCandidatesPage') },
            { path: '/app/users', lazy: page(() => import('../features/users/UsersPage.jsx'), 'UsersPage') },
            { path: '/app/skills', lazy: page(() => import('../features/skills/SkillsPage.jsx'), 'SkillsPage') },
            { path: '/app/audit-log', lazy: page(() => import('../features/audit/AuditLogPage.jsx'), 'AuditLogPage') },
            { path: '/app/settings', lazy: page(() => import('../features/settings/SettingsLayout.jsx'), 'SettingsLayout'), children: [
              { index: true, element: <Navigate replace to="weights" /> },
              { path: 'weights', lazy: page(() => import('../features/settings/WeightSettings.jsx'), 'WeightSettings') },
              { path: 'email', lazy: page(() => import('../features/settings/EmailSettings.jsx'), 'EmailSettings') },
              { path: 'privacy', lazy: page(() => import('../features/settings/PrivacySettings.jsx'), 'PrivacySettings') },
              { path: 'templates', lazy: page(() => import('../features/settings/TemplateSettings.jsx'), 'TemplateSettings') },
            ] },
          ] },
          { path: '/app/*', element: <NoAccess /> },
        ] }],
      },
      {
        element: <RequireRole roles={['platform_owner']} />,
        children: [{ lazy: page(() => import('./layouts/WorkLayout.jsx'), 'WorkLayout'), children: [
          { path: '/platform', lazy: page(() => import('../features/platform/PlatformPage.jsx'), 'PlatformPage') },
          { path: '/platform/companies', lazy: page(() => import('../features/platform/CompaniesPage.jsx'), 'CompaniesPage') },
          { path: '/platform/campaigns', lazy: page(() => import('../features/platform/PlatformCampaignsPage.jsx'), 'PlatformCampaignsPage') },
          { path: '/platform/campaigns/:id', lazy: page(() => import('../features/platform/PlatformCampaignsPage.jsx'), 'PlatformApplicantsPage') },
          { path: '/platform/applications/:id', lazy: page(() => import('../features/platform/PlatformCandidatePage.jsx'), 'PlatformCandidatePage') },
          { path: '/platform/skills', lazy: page(() => import('../features/skills/SkillsPage.jsx'), 'SkillsPage') },
          { path: '/platform/unknown-terms', lazy: page(() => import('../features/platform/UnknownTermsPage.jsx'), 'UnknownTermsPage') },
          { path: '/platform/audit-log', lazy: page(() => import('../features/audit/AuditLogPage.jsx'), 'AuditLogPage') },
          { path: '/platform/*', element: <NoAccess /> },
        ] }],
      },
      {
        element: <PageLayout />,
        children: [
          { path: '/', element: <RootRedirect /> },
          { path: '/jobs', element: <JobsPage /> },
          { path: '/jobs/:slug', element: <JobPage /> },
          { path: '/privacy', element: <PrivacyPage /> },
          { path: '/credits', element: <CreditsPage /> },
          { element: <RequireRole roles={['candidate']} />, children: [
            { path: '/me/applications', lazy: page(() => import('../features/my-applications/MyApplicationsPage.jsx'), 'MyApplicationsPage') },
            { path: '/me/applications/:id', lazy: page(() => import('../features/my-applications/MyApplicationPage.jsx'), 'MyApplicationPage') },
            { path: '/me/checker', lazy: page(() => import('../features/checker/CheckerPage.jsx'), 'CheckerPage') },
            { path: '/me/checker/:checkId', lazy: page(() => import('../features/checker/CheckResultPage.jsx'), 'CheckResultPage') },
            { path: '/me/profile', lazy: page(() => import('../features/profile/ProfilePage.jsx'), 'ProfilePage') },
          ] },
          // Vite removes this branch from production builds.
          ...(import.meta.env.DEV
            ? [{ path: '/dev/components', lazy: async () => ({ Component: (await import('../dev/ComponentGallery.jsx')).ComponentGallery }) }]
            : []),
          { path: '*', element: <NoAccess /> },
        ],
      },
    ],
  },
], { basename: import.meta.env.BASE_URL });
