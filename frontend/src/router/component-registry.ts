import { PersonalProfilePage } from "@/pages/management/profile";
import LearningPerformanceReportPage from "@/pages/analytics/learning-performance";
import AnalyticsReportsPage from "@/pages/analytics/reports";
import GoalsHabitsReportPageNew from "@/pages/analytics/goals-habits";
import LearningMilestonesReportPage from "@/pages/analytics/milestones";
import { MyLearningPage } from "@/pages/management/learning";
import { ModuleGroupsPage } from "@/pages/management/fams/ModuleGroupsPage";
import { ModulesPage } from "@/pages/management/fams/ModulesPage";
import { LocationPage } from "@/pages/management/rbac/location";
import NotificationCenterPage from "@/pages/notifications/NotificationCenterPage";
import EmailHistoryPage from "@/pages/communications/EmailHistoryPage";
import EmailComposePage from "@/pages/communications/EmailComposePage";
import EmailTemplatesPage from "@/pages/communications/EmailTemplatesPage";
import NotificationPoliciesPage from "@/pages/communications/NotificationPoliciesPage";
import RecommendedCoursesPage from "@/pages/student/RecommendedCoursesPage";
import LearningPathListPage from "@/pages/management/demo/learning-path/LearningPathListPage";
import LearningPathDetailPage from "@/pages/management/demo/learning-path/LearningPathDetailPage";
import CourseLearnerGradesPage from "@/pages/management/demo/course/pages/CourseLearnerGradesPage";
import ScoreManagementPage from "@/pages/management/exam/score-management";
import ExamCurriculumPage from "@/pages/management/exam/curriculum/ExamCurriculumPage";
import CalendarPage from "@/pages/management/calendar/CalendarPage";
import AuditPage from "@/pages/management/training/audit";
import TraineePage from "@/pages/management/training/trainee";
import LogWorkPage from "@/pages/management/training/log-work";
import TopicManagementPage from "@/pages/management/training/topic/TopicManagementPage";
import ProgramManagementPage from "@/pages/management/training/program/ProgramManagementPage";
import TechnicalGroupManagementPage from "@/pages/management/training/technical-group/TechnicalGroupManagementPage";
import ReportsPage from "@/pages/management/training/reports";
import ClassListPage from "@/pages/management/training/class/ClassListPage";
import ClassDetailPage from "@/pages/management/training/class/ClassDetailPage";
import ClassSetupPage from "@/pages/management/training/class/ClassSetupPage";
import SessionDetailPage from "@/pages/management/demo/session/SessionDetailPage";
import SessionManagementPage from "@/pages/management/demo/session/SessionManagementPage";
import { Logout } from "@/components/auth/Logout";
import { OAuth2RedirectHandler } from "@/components/auth/OAuth2RedirectHandler";
import AccountSecurityPage from "@/pages/auth/AccountSecurityPage";
import ChangePasswordPage from "@/pages/auth/ChangePasswordPage";
import ForgotPasswordPage from "@/pages/auth/ForgotPasswordPage";
import { Login } from "@/pages/auth/Login";
import RegisterPage from "@/pages/auth/RegisterPage";
import NotFoundPage from "@/pages/error/NotFoundPage";
import { Unauthorized } from "@/pages/error/Unauthorized";
import ProjectBoardPage from "@/pages/project/ProjectBoardPage";
import BacklogPage from "@/pages/management/backlog";
import { Dashboard } from "@/pages/management/dashboard";
import CurriculumManagementPage from "@/pages/management/demo/curriculum";
import RolePermissionMatrixPage from "@/pages/management/rbac/permission/RolePermissionMatrixPage";
import UserAnomalyDetectionPage from "@/pages/management/rbac/user-anomaly-detection";
import UserManagementReportPage from "@/pages/management/rbac/user-report";
import RoleFormPage from "@/pages/management/rbac/role/RoleFormPage";
import RoleAccessRequestsPage from "@/pages/management/rbac/role-request";
import RoleDelegationsPage from "@/pages/management/rbac/role-delegation";
import ExamManagementPage from "@/pages/management/exam";
import ExamDetailPage from "@/pages/management/exam/ExamDetailPage";
import ExamInterviewStandalonePage from "@/pages/management/exam/interview/ExamInterviewStandalonePage";
import LiveInterviewLandingPage from "@/pages/management/exam/interview/LiveInterviewLandingPage";
import TeacherInterviewRoomPage from "@/pages/management/exam/interview/TeacherInterviewRoomPage";
import ExamTemplatesPage from "@/pages/management/exam/templates";
import EssayAttemptDetailPage from "@/pages/management/exam/grading/EssayAttemptDetailPage";
import ExamSimilarityPage from "@/pages/management/exam/similarity/ExamSimilarityPage";
import ScoreAppealsPage from "@/pages/management/exam/appeals";
import UnifiedInvitationsPage, {
  StudentInvitationsRedirect,
} from "@/pages/invitations/InvitationsPage";
import TopicMarkGradebookDemoPage from "@/pages/management/demo/topic_mark_gradebook";
import TeamAllocationPage from "@/pages/management/team-allocation";
import TeamAllocationSetupPage from "@/pages/management/team-allocation/setup";
import TeamAllocationClassListPage from "@/pages/management/team-allocation/class-list";
import ProjectAssignmentPage from "@/pages/management/team-allocation/ProjectAssignmentPage";
import StudentExamList from "@/pages/student/StudentExamList";
import StudentExamPreparationPage from "@/pages/student/StudentExamPreparationPage";
import StudentExamTakingPage from "@/pages/student/StudentExamTakingPage";
import StudentInterviewRoomPage from "@/pages/student/StudentInterviewRoomPage";
import StudentInterviewWaitingPage from "@/pages/student/StudentInterviewWaitingPage";
import StudentJoinInterviewPage from "@/pages/student/StudentJoinInterviewPage";
import StudentLiveInterviewLandingPage from "@/pages/student/StudentLiveInterviewLandingPage";
import StudentLandingPage from "@/pages/student/StudentLandingPage";
import ExploreProjectsPage from "@/pages/student/projects/explore";
import StudentProjectDetailPage from "@/pages/student/projects/detail";
import StudentDraftTeamPage from "@/pages/student/draft-team";
import TeamCharterPage from "@/pages/management/workspace/TeamCharterPage";
import ProjectTemplateVersionPage from "@/pages/management/project-template-version";
import TeacherLandingPage from "@/pages/teacher/TeacherLandingPage";
import { MilestoneCreatePage } from "@/pages/management/project/milestone/pages/MilestoneCreatePage";
import { MilestoneDetailPage } from "@/pages/management/project/milestone/pages/MilestoneDetailPage";
import { MilestoneListPage } from "@/pages/management/project/milestone/pages/MilestoneListPage";
import { MilestoneEntryPage } from "@/pages/management/project/milestone/pages/MilestoneEntryPage";
import { TeamMilestoneDetailPage } from "@/pages/management/project/milestone/pages/TeamMilestoneDetailPage";
import TeamArtifactSubmissionPage from "@/pages/student/TeamArtifactSubmissionPage";
import TeamMilestoneSubmissionsPage from "@/pages/management/project/milestone/pages/TeamMilestoneSubmissionsPage";
import { RubricListPage } from "@/pages/management/project/rubric/pages/RubricListPage";
import { RubricCreatePage } from "@/pages/management/project/rubric/pages/RubricCreatePage";
import { RubricDetailPage } from "@/pages/management/project/rubric/pages/RubricDetailPage";
import { RubricEditPage } from "@/pages/management/project/rubric/pages/RubricEditPage";
import { SubmissionListPage } from "@/pages/management/project/milestone-submission/pages/SubmissionListPage";
import { SubmissionReviewPage } from "@/pages/management/project/milestone-submission/pages/SubmissionReviewPage";
import { StudentSubmissionPage } from "@/pages/student/milestone-submission/StudentSubmissionPage";
import { StudentSubmissionListPage } from "@/pages/student/milestone-submission/StudentSubmissionListPage";
import WorkspaceCandidatePage from "@/pages/management/workspace/WorkspaceCandidatePage";
import WorkspaceDetailPage from "@/pages/management/workspace/WorkspaceDetailPage";
import TaskGitActivityPage from "@/pages/management/workspace/TaskGitActivityPage";
import ProjectAnalyticsPage from "@/pages/management/analytics/project/ProjectAnalyticsPage";
import ProjectAnalyticsIndexPage from "@/pages/management/analytics/project/ProjectAnalyticsIndexPage";
import GitIntegrationIndexPage from "@/pages/management/git-integration/GitIntegrationIndexPage";
import GitHubCallbackPage from "@/pages/management/git-integration/GitHubCallbackPage";
import { createElement } from "react";
import TaskManagementPage from "@/pages/management/task";
import ProjectAlertsPage from "@/pages/management/alerts";
import ProjectReportsPage from "@/pages/management/project-reports";
import AiAssistantPage from "@/pages/management/ai-assistant";
import AiSuggestionWorkspacePage from "@/pages/management/ai-assistant/pages/AiSuggestionWorkspacePage";
import AiSuggestionDetailPage from "@/pages/management/ai-assistant/pages/AiSuggestionDetailPage";
import ProjectTemplateListPage from "@/pages/management/project-template";
import ExamSupervisorPage from "@/pages/management/exam/supervisor";
import { ProjectTemplateFormPage } from "@/pages/management/project-template/pages/ProjectTemplateFormPage";
import LearningPerformancePage from "@/pages/management/learning/reports/LearningPerformancePage";
import GoalsHabitsReportPage from "@/pages/management/learning/reports/GoalsHabitsReportPage";
import { ProjectTemplateDetailPage } from "@/pages/management/project-template/pages/ProjectTemplateDetailPage";
import ProjectTemplateReviewPage from "@/pages/management/project-template-review/ProjectTemplateReviewPage";
import ArtifactDraftPage from "@/pages/student/ArtifactDraftPage";
import StudentTeamMilestoneSubmissionsPage from "@/pages/student/StudentTeamMilestoneSubmissionsPage";
import MyScoresPage from "@/pages/student/MyScoresPage";
import MyAppealsPage from "@/pages/student/MyAppealsPage";
import ExamReviewPage from "@/pages/student/ExamReviewPage";
import PeerReviewListPage from "@/pages/student/PeerReviewListPage";
import PeerReviewFormPage from "@/pages/student/PeerReviewFormPage";
import PeerReviewFeedbackPage from "@/pages/student/PeerReviewFeedbackPage";
import PeerReviewOverviewPage from "@/pages/management/exam/reviews/PeerReviewOverviewPage";
import AnonymousAccessPage from "@/pages/exam/AnonymousAccessPage";
import AnonymousExamTakingPage from "@/pages/exam/AnonymousExamTakingPage";
import { ModuleGroupModulePage } from "@/pages/management/fams/ModuleGroupModulePage";
import AuditLogPage from "@/pages/management/audit-log";
import type { ComponentType } from "react";
import { buildEntityRoutes } from "./build-router";
import TrainerManagementPage from "@/pages/management/training/trainer/TrainerManagementPage";
import { Navigate } from "react-router-dom";

import SyllabusesPage from "@/pages/management/demo/syllabus";
import SyllabusDetailPage from "@/pages/management/demo/syllabus/detail";
import CreateCourseFromSyllabusPage from "@/pages/management/demo/syllabus/CreateCourseFromSyllabusPage";
import SyllabusCourseWorkspacePage from "@/pages/management/demo/syllabus/SyllabusCourseWorkspacePage";
import CourseUsagePage from "@/pages/management/demo/syllabus/CourseUsagePage";
import SyllabusTemplatesPage from "@/pages/management/demo/syllabus/SyllabusTemplatesPage";

import StudentSyllabusListPage from "@/pages/student/StudentSyllabusListPage";
import StudentSyllabusPage from "@/pages/student/StudentSyllabusPage";

import CourseReportPage from "@/pages/management/demo/report";
import StudentAnalyticsPage from "@/pages/management/analytics/StudentAnalyticsPage";
import StudentTablePage from "@/pages/management/student/StudentTablePage";
import CourseAnalyticsPage from "@/pages/management/demo/analytics";
import { CourseEnrollmentDetailPage } from "@/pages/management/demo/course/pages/CourseEnrollmentDetailPage";
import UnansweredQuestionsPage from "@/pages/management/demo/unanswered-questions";
import LessonReportsPage from "@/pages/management/demo/lesson-reports";
import CertificateDetailPage from "@/pages/management/demo/certificate/pages/CertificateDetailPage";
import VerifyCertificatePage from "@/pages/student/VerifyCertificatePage";
import EnrollmentLogPage from "@/pages/management/demo/enrollment/EnrollmentLogPage.tsx";
import DepartmentManagementPage from "@/pages/management/demo/department";
import CourseGradeDetailPage from "@/pages/student/CourseGradeDetailPage";
import MockInterviewsPage from "@/pages/management/project/interviews/MockInterviewsPage";
import StudentInterviewDetailPage from "@/pages/student/StudentInterviewDetailPage";
import RecordedInterviewManagementPage from "@/pages/management/project/interviews/RecordedInterviewManagementPage";
import RecordedInterviewResponsePage from "@/pages/student/RecordedInterviewResponsePage";
import SecurityCenterPage from "@/pages/management/security";
import StudentTransferPage from "@/pages/management/student/StudentTransferPage";

export interface RouteConfig {
  path: string;
  component: ComponentType;
  requiredPermission?: string;
  requiredPermissions?: string[];
  requireAll?: boolean;
  isPublic?: boolean;
  isModuleDriven?: boolean;
}

export const ROLE_HOME_PATHS = [
  "/dashboard",
  "/student",
  "/teacher",
] as const;

export const routes: RouteConfig[] = [
  { path: "/fams/ho-so-ca-nhan-oi-mat-khau", component: PersonalProfilePage },
  { path: "/fams/ho-so-ca-nhan-doi-mat-khau", component: PersonalProfilePage },
  { path: "/fams/profile", component: PersonalProfilePage },
  { path: "/profile", component: PersonalProfilePage },
  { path: "/account", component: PersonalProfilePage },
  { path: "/my-learning", component: MyLearningPage },
  { path: "/analytics", component: LearningPerformanceReportPage },
  { path: "/analytics/learning-performance", component: LearningPerformanceReportPage },
  { path: "/analytics/goals-habits", component: GoalsHabitsReportPageNew },
  { path: "/analytics/milestones", component: LearningMilestonesReportPage },
  { path: "/analytics/reports", component: AnalyticsReportsPage },
  { path: "/my-learning/reports/performance", component: LearningPerformancePage },
  { path: "/my-learning/reports/goals-habits", component: GoalsHabitsReportPage },
  { path: "/fams/my-learning", component: MyLearningPage },
  { path: "/learning", component: MyLearningPage },
  { path: "/menu-groups", component: ModuleGroupsPage, requiredPermission: "MENU_READ" },
  { path: "/menus", component: ModulesPage, requiredPermission: "MENU_READ" },
  { path: "/module-groups", component: ModuleGroupsPage, requiredPermission: "MENU_READ" },
  { path: "/modules", component: ModulesPage, requiredPermission: "MENU_READ" },
  { path: "/locations", component: LocationPage, requiredPermission: "LOCATION_READ" },
  { path: "/management/rbac/locations", component: LocationPage, requiredPermission: "LOCATION_READ" },
  {
    path: "/system-management/locations",
    component: LocationPage,
    requiredPermission: "LOCATION_READ",
    isModuleDriven: true,
  },
  {
    path: "/student-transfers",
    component: StudentTransferPage,
    requiredPermissions: ["STUDENT_TRANSFER_READ", "STUDENT_TRANSFER_UPDATE"],
  },
  { path: "/interviews", component: MockInterviewsPage, requiredPermission: "INTERVIEW_READ", isModuleDriven: true },
  { path: "/student/interviews/:interviewId", component: StudentInterviewDetailPage, requiredPermission: "INTERVIEW_READ" },
  { path: "/student/interviews/recorded/:invitationId", component: RecordedInterviewResponsePage, requiredPermission: "INTERVIEW_READ" },
  { path: "/interviews/recordings/:invitationId", component: RecordedInterviewManagementPage, requiredPermissions: ["INTERVIEW_SCORE", "INTERVIEW_MANAGE"] },
  { path: "/interviews/recordings", component: RecordedInterviewManagementPage, requiredPermissions: ["INTERVIEW_SCORE", "INTERVIEW_MANAGE"] },
  { path: "/interviews/record/:token", component: RecordedInterviewResponsePage, isPublic: true },
  { path: "/trainers", component: TrainerManagementPage, requiredPermission: "TRAINER_READ" },
  { path: "/admin/audit-log", component: AuditLogPage, requiredPermission: "USER_READ", isModuleDriven: true },
  // TRAINING OPERATIONS & LMS
  { path: "/training/audit", component: AuditPage, isModuleDriven: true },
  { path: "/training/trainee", component: TraineePage, isModuleDriven: true },
  { path: "/training/log-work", component: LogWorkPage, isModuleDriven: true },
  { path: "/training/content", component: TopicManagementPage, isModuleDriven: true },
  { path: "/subjects", component: TopicManagementPage, requiredPermission: "SUBJECT_READ", isModuleDriven: true },
  { path: "/topics", component: TopicManagementPage, requiredPermission: "SUBJECT_READ" },
  { path: "/training/topics", component: TopicManagementPage, requiredPermission: "SUBJECT_READ" },
  { path: "/programs", component: ProgramManagementPage, requiredPermission: "PROGRAM_READ", isModuleDriven: true },
  { path: "/training/programs", component: ProgramManagementPage, requiredPermission: "PROGRAM_READ" },
  { path: "/technical-groups", component: TechnicalGroupManagementPage, requiredPermission: "TECHNICAL_GROUP_READ", isModuleDriven: true },
  { path: "/class-setup", component: ClassSetupPage, requiredPermission: "CLASS_READ", isModuleDriven: true },
  { path: "/training/reports", component: ReportsPage, isModuleDriven: true },
  { path: "/classes", component: ClassListPage, requiredPermission: "SESSION_READ", isModuleDriven: true },
  { path: "/classes/:classId", component: ClassDetailPage, requiredPermission: "SESSION_READ" },
  { path: "/training-operations/class-details/:classCode", component: ClassDetailPage, requiredPermission: "SESSION_READ" },
  { path: "/class-details/:classId", component: ClassDetailPage, requiredPermission: "SESSION_READ" },
  { path: "/sessions/:sessionId", component: SessionDetailPage, requiredPermission: "SESSION_READ" },
  { path: "/sessions", component: SessionManagementPage, requiredPermission: "SESSION_READ" },
  { path: "/calendar", component: CalendarPage, requiredPermission: "SESSION_READ" },
  { path: "/calendar/preview", component: CalendarPage, requiredPermission: "SESSION_READ" },
  { path: "/courses/:id/grades", component: CourseLearnerGradesPage, requiredPermissions: ["COURSE_REPORT_READ", "EXAM_READ"] },
  { path: "/tasks", component: TaskManagementPage, requiredPermission: "TASK_READ" },
  { path: "/management/alerts", component: ProjectAlertsPage, requiredPermission: "PROJECT_ALERT_READ" },
  { path: "/management/reports/projects", component: ProjectReportsPage, requiredPermission: "PROJECT_REPORT_READ" },
  { path: "/tasks/create", component: TaskManagementPage, requiredPermission: "TASK_CREATE" },
  { path: "/tasks/:id/edit", component: TaskManagementPage, requiredPermission: "TASK_UPDATE" },
  { path: "/tasks/:id/detail", component: TaskManagementPage, requiredPermission: "TASK_READ" },
  { path: "/project-templates", component: ProjectTemplateListPage, requiredPermission: "PROJECT_TEMPLATE_READ" },
  { path: "/ai-assistant/suggestions", component: AiSuggestionWorkspacePage, requiredPermission: "PROJECT_TEMPLATE_CREATE" },
  { path: "/ai-assistant/suggestions/:id", component: AiSuggestionDetailPage, requiredPermission: "PROJECT_TEMPLATE_CREATE" },
  { path: "/ai-assistant", component: AiAssistantPage, requiredPermission: "PROJECT_TEMPLATE_CREATE" },
  { path: "/project-template-versions", component: ProjectTemplateVersionPage, requiredPermission: "PROJECT_TEMPLATE_READ" },
  { path: "/project-templates/create", component: ProjectTemplateFormPage, requiredPermission: "PROJECT_TEMPLATE_CREATE" },
  { path: "/project-templates/:id/edit", component: ProjectTemplateFormPage, requiredPermission: "PROJECT_TEMPLATE_UPDATE" },
  { path: "/project-templates/:id/detail", component: ProjectTemplateDetailPage, requiredPermission: "PROJECT_TEMPLATE_READ" },
  { path: "/project-templates/:templateId/reviews", component: ProjectTemplateReviewPage, requiredPermission: "PROJECT_TEMPLATE_REVIEW" },
  { path: "/project-templates/:templateId/reviews/:reportId", component: ProjectTemplateReviewPage, requiredPermission: "PROJECT_TEMPLATE_REVIEW" },

  // FAMS MODULE GROUP MODULE
  {
    path: "/fams/module-group-module",
    component: ModuleGroupModulePage,
    isPublic: true,
  },
  {
    path: "/module-group-module",
    component: ModuleGroupModulePage,
    isPublic: true,
  },

  // ROLE HOME
  {
    path: "/dashboard",
    component: Dashboard,
  },
  {
    path: "/student",
    component: StudentLandingPage,
  },
  {
    path: "/teacher",
    component: TeacherLandingPage,
  },

  // DASHBOARD
  {
    path: "/dashboard",
    component: Dashboard,
    isModuleDriven: true,
  },

  // RBAC
  {
    path: "/ai-abnormal-user-detection",
    component: UserAnomalyDetectionPage,
    requiredPermission: "USER_READ",
  },
  {
    path: "/user-management-report",
    component: UserManagementReportPage,
    requiredPermission: "USER_READ",
  },
  {
    path: "/role-requests",
    component: RoleAccessRequestsPage,
  },
  {
    path: "/role-delegations",
    component: RoleDelegationsPage,
  },
  {
    path: "/roles/create",
    component: RoleFormPage,
    requiredPermissions: ["ROLE_CREATE", "PERMISSION_READ"],
    requireAll: true,
  },
  {
    path: "/roles/:id/edit",
    component: RoleFormPage,
    requiredPermissions: ["ROLE_READ", "ROLE_UPDATE", "PERMISSION_READ"],
    requireAll: true,
  },
  {
    path: "/roles/:id/clone",
    component: RoleFormPage,
    requiredPermissions: ["ROLE_READ", "ROLE_CREATE", "PERMISSION_READ"],
    requireAll: true,
  },
  {
    path: "/role-permissions",
    component: RolePermissionMatrixPage,
    requiredPermissions: ["ROLE_READ", "PERMISSION_READ", "ROLE_UPDATE"],
    requireAll: true,
  },

  // EXAMS
  {
    path: "/exams/score-management",
    component: ScoreManagementPage,
    requiredPermission: "EXAM_UPDATE",
  },
  {
    path: "/exams/curriculum",
    component: ExamCurriculumPage,
    requiredPermission: "EXAM_UPDATE",
  },
  {
    path: "/exams",
    component: ExamManagementPage,
    isModuleDriven: true,
    requiredPermission: "EXAM_UPDATE",
  },

  {
    path: "/exams/supervisor",
    component: ExamSupervisorPage,
    requiredPermission: "EXAM_UPDATE",
  },

  {
    path: "/exams/templates",
    component: ExamTemplatesPage,
    requiredPermission: "EXAM_UPDATE",
  },

  // INVITATIONS
  {
    path: "/invitations",
    component: UnifiedInvitationsPage,
    requiredPermission: "INVITATION_READ",
  },

  // One page per exam with 5 tabs: Edit, Questions, Grading, Invitations, Statistics.
  {
    path: "/exams/:examId",
    component: ExamDetailPage,
    requiredPermission: "EXAM_UPDATE",
  },
  {
    path: "/exams/:examId/questions",
    component: ExamDetailPage,
    requiredPermission: "EXAM_UPDATE",
  },
  {
    path: "/exams/:examId/edit",
    component: ExamDetailPage,
    requiredPermission: "EXAM_UPDATE",
  },
  {
    path: "/exams/:examId/grading",
    component: ExamDetailPage,
    requiredPermission: "EXAM_UPDATE",
  },
  {
    path: "/exams/:examId/invitations",
    component: ExamDetailPage,
    requiredPermission: "INVITATION_READ",
  },
  {
    path: "/exams/:examId/result-statistics",
    component: ExamDetailPage,
    requiredPermission: "EXAM_UPDATE",
  },
  {
    path: "/exams/:examId/interview",
    component: ExamDetailPage,
    requiredPermission: "EXAM_UPDATE",
  },
  {
    path: "/interviews",
    component: LiveInterviewLandingPage,
    requiredPermission: "EXAM_UPDATE",
    isModuleDriven: true,
  },
  {
    path: "/interviews/:sessionId/room",
    component: TeacherInterviewRoomPage,
    requiredPermission: "EXAM_UPDATE",
  },
  {
    path: "/exams/interview-legacy",
    component: ExamInterviewStandalonePage,
    requiredPermission: "EXAM_UPDATE",
  },

  {
    path: "/exams/:examId/similarity",
    component: ExamSimilarityPage,
    requiredPermission: "EXAM_UPDATE",
  },
  {
    path: "/exams/:examId/grading/similarity",
    component: ExamSimilarityPage,
    requiredPermission: "EXAM_UPDATE",
  },

  {
    path: "/exams/:examId/grading/:attemptId",
    component: EssayAttemptDetailPage,
    requiredPermission: "EXAM_UPDATE",
  },

  // SCORE APPEALS
  {
    path: "/exams/appeals",
    component: ScoreAppealsPage,
    requiredPermission: "SCORE_APPEAL_READ",
  },

  // ANONYMOUS EXAM ACCESS
  {
    path: "/anonymous-exam",
    component: AnonymousAccessPage,
    isPublic: true,
  },
  {
    path: "/anonymous-exam/take",
    component: AnonymousExamTakingPage,
    isPublic: true,
  },

  // STUDENT INVITATIONS
  {
    path: "/student/invitations",
    component: StudentInvitationsRedirect,
    requiredPermission: "INVITATION_READ",
  },

  // TOPIC MARKS
  {
    // Student backlog view (also served at /sprints for non-admin roles).
    path: "/backlogs",
    component: BacklogPage,
    requiredPermission: "SPRINT_READ",
    isModuleDriven: false,
  },
  {
    path: "/topic-marks",
    component: TopicMarkGradebookDemoPage,
    requiredPermission: "SESSION_READ",
    isModuleDriven: false,
  },
  {
    path: "/topic-marks/gradebook-demo",
    component: TopicMarkGradebookDemoPage,
    requiredPermission: "STUDENT_SCORE_READ",
    isModuleDriven: true,
  },

  // M3 ADMIN / TEACHER
  {
    path: "/syllabuses",
    component: SyllabusesPage,
    requiredPermission: "SYLLABUS_READ",
    isModuleDriven: true,
  },
  {
    path: "/syllabuses/:id/workspace",
    component: SyllabusCourseWorkspacePage,
    requiredPermission: "SYLLABUS_READ",
    isModuleDriven: false,
  },
  {
    path: "/syllabuses/:id/create-course",
    component: CreateCourseFromSyllabusPage,
    // The page and Backend also require all four authorities, not any single authority.
    requiredPermission: "SYLLABUS_READ",
    isModuleDriven: false,
  },
  {
    path: "/syllabuses/:id",
    component: SyllabusDetailPage,
    requiredPermission: "SYLLABUS_READ",
    isModuleDriven: false,
  },

  {
    path: "/team-allocation",
    component: TeamAllocationClassListPage,
    requiredPermission: "PEO_TEAM_ALLOCATE",
    isModuleDriven: true,
  },
  {
    path: "/team-allocation/classes/:classId",
    component: TeamAllocationPage,
    requiredPermissions: ["PEO_TEAM_ALLOCATE", "PRJ_WORKSPACE_MANAGE"],
  },
  {
    // Allocation workspace of one session: "Allocate Teams" + "Set up Teams".
    path: "/team-allocation/classes/:classId/setup",
    component: TeamAllocationSetupPage,
    requiredPermissions: ["PEO_TEAM_ALLOCATE", "PRJ_WORKSPACE_MANAGE"],
  },
  {
    path: "/team-allocation/classes/:classId/assign",
    component: ProjectAssignmentPage,
    requiredPermissions: ["PEO_TEAM_ALLOCATE", "PRJ_WORKSPACE_MANAGE"],
  },
  {
    // US-09: mock Project Template catalogue (Project Management tab).
    // Module-driven: `useSidebarMenus` injects the matching student module
    // entry, and `App` resolves it through the module-driven component map.
    // Without `isModuleDriven`, the injected module route would shadow this
    // route with a "missing component" redirect (page not found).
    // No permission string because the Project Template module is not seeded
    // yet; access is limited to authenticated users, and the data scope is
    // mocked in `mocks/project-templates.mock.ts`.
    path: "/student/projects/explore",
    component: ExploreProjectsPage,
    isModuleDriven: true,
  },
  {
    // US-09 / AC02: full project brief on its own page (no modal).
    // Reached from a catalogue card on `/student/projects/explore`.
    path: "/student/projects/detail/:projectId",
    component: StudentProjectDetailPage,
  },
  {
    // US-10: the student (team leader) screen that assigns a project template
    // to the DRAFT teams they lead. Authenticated users only; the backend
    // enforces ownership (team role PM) and the capacity window.
    path: "/student/draft-team",
    component: StudentDraftTeamPage,
    isModuleDriven: true,
  },
  { path: "/project-board", component: ProjectBoardPage },
  { path: "/student/team/charter", component: TeamCharterPage, requiredPermissions: ["TEAM_READ", "WORKSPACE_READ", "VIEW_PROJECT_WORKSPACE"] },
  { path: "/mentor/teams", component: TeamCharterPage, requiredPermissions: ["TEAM_READ", "WORKSPACE_READ", "VIEW_PROJECT_WORKSPACE"] },
  { path: "/workspaces/candidates", component: WorkspaceCandidatePage, requiredPermission: "WORKSPACE_READ" },
  { path: "/management/workspaces", component: WorkspaceCandidatePage, requiredPermission: "WORKSPACE_READ" },
  { path: "/management/workspaces/candidates", component: WorkspaceCandidatePage, requiredPermission: "WORKSPACE_READ" },
  { path: "/management/workspaces/:id", component: WorkspaceDetailPage, requiredPermission: "WORKSPACE_READ" },
  { path: "/management/workspaces/:workspaceId/tasks/:taskId/git-activities", component: TaskGitActivityPage,
    requiredPermissions: ["WORKSPACE_READ", "VIEW_PROJECT_WORKSPACE"] },
  { path: "/management/project-teams", component: () => createElement(Navigate, { to: "/management/workspaces/candidates", replace: true }), requiredPermission: "WORKSPACE_READ" },
  { path: "/milestones", component: MilestoneListPage, requiredPermission: "MILESTONE_READ" },
  { path: "/milestones/teams", component: MilestoneEntryPage, requiredPermission: "MILESTONE_READ" },
  { path: "/projects/:projectId/milestones", component: MilestoneListPage, requiredPermission: "MILESTONE_READ" },
  { path: "/projects/:projectId/analytics", component: ProjectAnalyticsPage, requiredPermission: "PROJECT_ANALYTICS_READ" },
  { path: "/analytics/projects", component: ProjectAnalyticsIndexPage, requiredPermission: "PROJECT_ANALYTICS_READ" },
  // GI-01: GitHub App installations of the organization (not tied to a project).
  { path: "/git-integration", component: GitIntegrationIndexPage, requiredPermissions: ["GIT_INTEGRATION_READ", "GIT_INTEGRATION_MANAGE"] },
  // Former project-level page; installations are organization-wide now.
  { path: "/projects/:projectId/git-integration", component: () => createElement(Navigate, { to: "/git-integration", replace: true }) },
  // Must equal the GitHub App "Callback URL". Public so an ended session can be
  // explained instead of silently dropping the one-time code; the page checks sign-in itself.
  { path: "/git-integration/github/callback", component: GitHubCallbackPage, isPublic: true },
  { path: "/teams/:teamId/milestones/new", component: MilestoneCreatePage, requiredPermission: "MILESTONE_WRITE" },
  { path: "/teams/:teamId/milestones/:milestoneId/edit", component: MilestoneCreatePage, requiredPermission: "MILESTONE_WRITE" },
  { path: "/teams/:teamId/milestones/:milestoneId", component: TeamMilestoneDetailPage, requiredPermission: "MILESTONE_READ" },
  { path: "/teams/:teamId/milestones/:milestoneId/submit", component: TeamArtifactSubmissionPage, requiredPermission: "ARTIFACT_READ" },
  { path: "/teams/:teamId/milestones/:milestoneId/submissions", component: TeamMilestoneSubmissionsPage },
  { path: "/student/teams/:teamId/milestones/:milestoneId/submissions", component: StudentTeamMilestoneSubmissionsPage, requiredPermission: "ARTIFACT_READ" },
  {
    path: "/projects/:projectId/milestones/new",
    component: MilestoneCreatePage,
  },
  { path: "/projects/:projectId/milestones/:milestoneId/edit", component: MilestoneCreatePage, requiredPermission: "MILESTONE_WRITE" },
  {
    path: "/projects/:projectId/milestones/:milestoneId",
    component: MilestoneDetailPage,
  },
  {
    path: "/projects/:projectId/milestones/:milestoneId/submit",
    component: ArtifactDraftPage,
    requiredPermission: "ARTIFACT_READ",
  },
  { path: "/rubrics", component: RubricListPage },
  { path: "/rubrics/new", component: RubricCreatePage },
  { path: "/rubrics/:rubricId", component: RubricDetailPage },
  { path: "/rubrics/:rubricId/versions/:versionId/edit", component: RubricEditPage },
  { path: "/milestone-submissions", component: SubmissionListPage },
  { path: "/milestone-submissions/:submissionId/review", component: SubmissionReviewPage },
  { path: "/milestone-submissions/:submissionId", component: SubmissionReviewPage },
  { path: "/student/milestone-submissions", component: StudentSubmissionListPage },
  { path: "/student/milestone-submissions/:submissionId", component: StudentSubmissionPage },
  { path: "/student/milestone-submissions/:submissionId/edit", component: StudentSubmissionPage },
  {
    path: "/syllabuses/course-usage",
    component: CourseUsagePage,
    requiredPermission: "SYLLABUS_READ",
    isModuleDriven: true,
  },
  {
    path: "/syllabuses/templates",
    component: SyllabusTemplatesPage,
    requiredPermission: "SYLLABUS_CREATE",
    isModuleDriven: true,
  },
  // M3 STUDENT VIEW
  {
    path: "/student/syllabuses",
    component: StudentSyllabusListPage,
    requiredPermission: "COURSE_READ",
    isModuleDriven: false,
  },
  {
    path: "/student/syllabuses/:id",
    component: StudentSyllabusPage,
    requiredPermission: "COURSE_READ",
    isModuleDriven: false,
  },

  // CERTIFICATES
  {
    path: "/my-certificates/:verificationToken",
    component: CertificateDetailPage,
    isModuleDriven: false,
  },
  {
    path: "/verify-certificate",
    component: VerifyCertificatePage,
    isPublic: true,
    isModuleDriven: false,
  },
  {
    path: "/verify-certificate/:verificationToken",
    component: VerifyCertificatePage,
    isPublic: true,
    isModuleDriven: false,
  },

  { path: "/notifications", component: NotificationCenterPage, isModuleDriven: false },
  {
    path: "/communications/email-history",
    component: EmailHistoryPage,
    requiredPermission: "EMAIL_LOG_READ",
    isModuleDriven: false,
  },
  {
    path: "/communications/email-compose",
    component: EmailComposePage,
    requiredPermission: "EMAIL_SEND",
    isModuleDriven: false,
  },
  {
    path: "/communications/email-templates",
    component: EmailTemplatesPage,
    requiredPermission: "EMAIL_TEMPLATE_READ",
    isModuleDriven: false,
  },
  {
    path: "/communications/policies",
    component: NotificationPoliciesPage,
    requiredPermission: "NOTIFICATION_POLICY_MANAGE",
    isModuleDriven: false,
  },
  { path: "/student/recommendations", component: RecommendedCoursesPage, requiredPermission: "ENROLLMENT_CREATE", isModuleDriven: false },
  { path: "/learning-paths", component: LearningPathListPage, requiredPermission: "COURSE_READ", isModuleDriven: false },
  { path: "/learning-paths/:id", component: LearningPathDetailPage, requiredPermission: "COURSE_READ", isModuleDriven: false },
  // STUDENT
  {
    path: "/student",
    component: StudentLandingPage,
    requiredPermission: "BOOK_READ",
  },
  {
    path: "/student/exams",
    component: StudentExamList,
    requiredPermission: "EXAM_READ",
    isModuleDriven: true,
  },

  {
    path: "/student/exams/:examId/prepare",
    component: StudentExamPreparationPage,
    requiredPermission: "EXAM_TAKE",
  },

  {
    path: "/student/exams/:examId/take",
    component: StudentExamTakingPage,
    requiredPermission: "EXAM_TAKE",
  },

  {
    path: "/student/exams/:examId/interview",
    component: StudentInterviewRoomPage,
    requiredPermission: "EXAM_TAKE",
  },
  {
    path: "/interviews/join",
    component: StudentJoinInterviewPage,
    isPublic: true,
  },
  {
    path: "/student/interviews/:sessionId",
    component: StudentInterviewWaitingPage,
    requiredPermission: "EXAM_TAKE",
  },
  {
    path: "/student/interviews",
    component: StudentLiveInterviewLandingPage,
    requiredPermission: "EXAM_TAKE",
  },

  {
    path: "/student/exams/attempts/:attemptId/review",
    component: ExamReviewPage,
    requiredPermission: "EXAM_TAKE",
  },

  // PEER / SELF REVIEW (UFR-EXM-012)
  {
    path: "/student/reviews",
    component: PeerReviewListPage,
    requiredPermission: "EXAM_REVIEW_READ",
    isModuleDriven: false,
  },

  {
    path: "/student/reviews/:assignmentId",
    component: PeerReviewFormPage,
    requiredPermission: "EXAM_REVIEW_READ",
    isModuleDriven: false,
  },

  {
    path: "/student/feedback",
    component: PeerReviewFeedbackPage,
    requiredPermission: "EXAM_REVIEW_READ",
    isModuleDriven: false,
  },

  {
    path: "/exams/:examId/reviews",
    component: PeerReviewOverviewPage,
    requiredPermission: "EXAM_REVIEW_VIEW_ALL",
    isModuleDriven: false,
  },

  // MY SCORES / MY APPEALS
  {
    path: "/my-scores",
    component: MyScoresPage,
    requiredPermission: "STUDENT_SCORE_VIEW_OWN",
    isModuleDriven: true,
  },

  {
    path: "/my-scores/:courseId",
    component: CourseGradeDetailPage,
    requiredPermission: "STUDENT_SCORE_VIEW_OWN",
    isModuleDriven: false,
  },

  {
    path: "/my-appeals",
    component: MyAppealsPage,
    requiredPermission: "SCORE_APPEAL_VIEW_OWN",
  },

  // TEACHER
  {
    path: "/teacher",
    component: TeacherLandingPage,
    requiredPermission: "BOOK_UPDATE",
  },

  // DYNAMIC ENTITY ROUTES
  ...buildEntityRoutes(),

  // AUTHENTICATION
  {
    path: "/account/security",
    component: AccountSecurityPage,
  },
  {
    path: "/change-password",
    component: ChangePasswordPage,
    isPublic: true,
  },
  {
    path: "/not-found-page",
    component: NotFoundPage,
    isPublic: true,
  },
  {
    path: "/login",
    component: Login,
    isPublic: true,
  },
  {
    path: "/logout",
    component: Logout,
    isPublic: true,
  },
  {
    path: "/register",
    component: RegisterPage,
    isPublic: true,
  },
  {
    path: "/forgot-password",
    component: ForgotPasswordPage,
    isPublic: true,
  },
  {
    path: "/oauth2/redirect",
    component: OAuth2RedirectHandler,
    isPublic: true,
  },
  {
    path: "/unauthorized",
    component: Unauthorized,
    isPublic: true,
  },


  // SECURITY CENTER (ADMIN only)
  {
    path: "/admin/security",
    component: SecurityCenterPage,
    isModuleDriven: true,
  },

  // CURRICULUM
  {
    path: "/curriculum",
    component: CurriculumManagementPage,
    requiredPermission: "SECTION_READ",
    isModuleDriven: true,
  },

  // COURSE REPORT
  {
    path: "/students/table",
    component: StudentTablePage,
    requiredPermissions: ["STUDENT_READ", "USER_READ", "DEPARTMENT_READ"],
    requireAll: true,
  },
  {
    path: "/analytics/students",
    component: StudentAnalyticsPage,
    requiredPermission: "STUDENT_ANALYTICS_READ",
    isModuleDriven: true,
  },
  {
    path: "/course-enrollments",
    component: CourseReportPage,
    requiredPermission: "COURSE_REPORT_READ",
    isModuleDriven: true,
  },
  {
    path: "/course-analytics",
    component: CourseAnalyticsPage,
    requiredPermission: "COURSE_REPORT_READ",
    isModuleDriven: true,
  },
  {
    path: "/course-enrollments/:id",
    component: CourseEnrollmentDetailPage,
    requiredPermission: "COURSE_REPORT_READ",
    isModuleDriven: false,
  },

  // Q&A
  {
    path: "/unanswered-questions",
    component: UnansweredQuestionsPage,
    requiredPermission: "LESSON_ANSWER_CREATE",
    isModuleDriven: true,
  },

  // LESSON REPORTS
  {
    path: "/lesson-reports",
    component: LessonReportsPage,
    requiredPermission: "LESSON_REPORT_READ",
    isModuleDriven: true,
  },

  // ENROLLMENT LOGS
  {
    path: "/enrollment-logs",
    component: EnrollmentLogPage,
    isModuleDriven: true,
  },

  // MANAGE STUDENT
  {
    path: "/manage-students",
    component: DepartmentManagementPage,
    requiredPermission: "DEPARTMENT_READ",
    isModuleDriven: true,
  },
  {
    path: "/system-management/departments",
    component: DepartmentManagementPage,
    requiredPermission: "DEPARTMENT_READ",
    isModuleDriven: true,
  },
];
