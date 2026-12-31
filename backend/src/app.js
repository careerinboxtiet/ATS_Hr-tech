import express from 'express';
import { checkCsrf, checkOrigin } from '#src/middleware/csrf.js';
import { errorHandler, unknownRoute } from '#src/middleware/errors.js';
import { httpLogger } from '#src/middleware/http-logger.js';
import { rateLimit } from '#src/middleware/rate-limit.js';
import { requestId } from '#src/middleware/request-id.js';
import { securityHeaders } from '#src/middleware/security-headers.js';
import { loadSession } from '#src/middleware/session.js';
import { applicationEmailRoutes } from '#src/modules/application-emails/routes.js';
import { applicationRoutes, campaignApplicationRoutes, candidateRoutes, topCandidateRoutes } from '#src/modules/applications/routes.js';
import { auditRoutes, platformAuditRoutes } from '#src/modules/audit/routes.js';
import { authRoutes } from '#src/modules/auth/routes.js';
import { campaignRoutes, jdRoutes } from '#src/modules/campaigns/routes.js';
import { checkRoutes } from '#src/modules/checks/routes.js';
import { companyRoutes } from '#src/modules/companies/routes.js';
import { dashboardRoutes, searchRoutes, teamRoutes } from '#src/modules/dashboard/routes.js';
import { emailTemplateRoutes } from '#src/modules/email-templates/routes.js';
import { emailRoutes } from '#src/modules/emails/routes.js';
import { eventRoutes } from '#src/modules/events/routes.js';
import { exportRoutes } from '#src/modules/exports/routes.js';
import { healthRoutes } from '#src/modules/health/routes.js';
import { meRoutes } from '#src/modules/me/routes.js';
import { messageRoutes } from '#src/modules/messages/routes.js';
import { myApplicationRoutes } from '#src/modules/my-applications/routes.js';
import { applicationNoteRoutes, noteRoutes } from '#src/modules/notes/routes.js';
import { notificationRoutes } from '#src/modules/notifications/routes.js';
import { platformActivityRoutes, platformApplicationRoutes, platformCampaignRoutes } from '#src/modules/platform/routes.js';
import { consentRoutes, dataExportRoutes, deletionRoutes } from '#src/modules/privacy/routes.js';
import { publicJobRoutes } from '#src/modules/public-jobs/routes.js';
import { resumeRoutes } from '#src/modules/resumes/routes.js';
import { settingsRoutes } from '#src/modules/settings/routes.js';
import { sharedSkillRoutes, skillRoutes, unknownTermRoutes } from '#src/modules/skills/routes.js';
import { attentionRoutes, bulkItemRoutes, bulkUploadRoutes, campaignUploadRoutes, correctionRoutes } from '#src/modules/bulk-uploads/routes.js';
import { bulkStageRoutes, stageRoutes } from '#src/modules/stages/routes.js';
import { taskRoutes } from '#src/modules/tasks/routes.js';
import { userRoutes } from '#src/modules/users/routes.js';

/** Every feature is mounted here. The isolation tests walk this map, so a new module is covered at once. */
export const API_ROUTES = {
  '/auth': authRoutes,
  '/events': eventRoutes,
  '/me/notifications': notificationRoutes,
  '/me': meRoutes,
  '/public/campaigns': publicJobRoutes,
  '/candidate/resume': resumeRoutes,
  '/candidate/checks': checkRoutes,
  '/candidate/applications': myApplicationRoutes,
  '/candidate/consents': consentRoutes,
  '/candidate/data-export': dataExportRoutes,
  '/candidate/deletion-request': deletionRoutes,
  '/company/campaigns/:id/applications': campaignApplicationRoutes,
  '/company/campaigns/:id/bulk-stage': bulkStageRoutes,
  '/company/campaigns/:id/bulk-uploads': campaignUploadRoutes,
  '/company/campaigns/:id/export': exportRoutes,
  '/company/campaigns/:id/needs-attention': attentionRoutes,
  '/company/campaigns': campaignRoutes,
  '/company/bulk-uploads': bulkUploadRoutes,
  '/company/bulk-upload-items': bulkItemRoutes,
  '/company/jd': jdRoutes,
  '/company/applications/:id/stage': stageRoutes,
  '/company/applications/:id/notes': applicationNoteRoutes,
  '/company/applications/:id/email': applicationEmailRoutes,
  '/company/applications/:id/fields': correctionRoutes,
  '/company/applications': applicationRoutes,
  '/company/notes': noteRoutes,
  '/company/skills': skillRoutes,
  '/company/users': userRoutes,
  '/company/dashboard': dashboardRoutes,
  '/company/search': searchRoutes,
  '/company/team': teamRoutes,
  '/company/candidates': candidateRoutes,
  '/company/top-candidates': topCandidateRoutes,
  '/company/tasks': taskRoutes,
  '/company/messages': messageRoutes,
  '/company/emails': emailRoutes,
  '/company/email-templates': emailTemplateRoutes,
  '/company/settings': settingsRoutes,
  '/company/audit-logs': auditRoutes,
  '/platform/companies': companyRoutes,
  '/platform/activity': platformActivityRoutes,
  '/platform/campaigns': platformCampaignRoutes,
  '/platform/applications': platformApplicationRoutes,
  '/platform/skills': sharedSkillRoutes,
  '/platform/unknown-terms': unknownTermRoutes,
  '/platform/audit-logs': platformAuditRoutes,
};

export function createApp() {
  const api = express.Router();
  api.use(express.json({ limit: '200kb' }), loadSession, checkOrigin, checkCsrf, rateLimit('api'));
  for (const [path, routes] of Object.entries(API_ROUTES)) api.use(path, routes);

  return express()
    .disable('x-powered-by')
    .set('trust proxy', 1)
    .use(requestId, httpLogger, securityHeaders)
    .use('/api/v1/health', healthRoutes)
    .use('/api/v1', api)
    .use(unknownRoute)
    .use(errorHandler);
}
