import CourseResourcesPage from "@/pages/management/demo/enrollment/CourseResourcesPage";
import { Logout } from "@/components/auth/Logout";
import { OAuth2RedirectHandler } from "@/components/auth/OAuth2RedirectHandler";
import ForgotPasswordPage from "@/pages/auth/ForgotPasswordPage";
import { Login } from "@/pages/auth/Login";
import RegisterPage from "@/pages/auth/RegisterPage";
import NotFoundPage from "@/pages/error/NotFoundPage";
import { Unauthorized } from "@/pages/error/Unauthorized";
import { Dashboard } from "@/pages/management/dashboard";
import RolePermissionMatrixPage from "@/pages/management/rbac/permission/RolePermissionMatrixPage";
import RoleFormPage from "@/pages/management/rbac/role/RoleFormPage";
import ExamManagementPage from "@/pages/management/exam";
import TopicMarkGradebookDemoPage from "@/pages/management/demo/topic_mark_gradebook";
import StudentExamList from "@/pages/student/StudentExamList";
import StudentLandingPage from "@/pages/student/StudentLandingPage";
import TeacherLandingPage from "@/pages/teacher/TeacherLandingPage";
import { ModuleGroupsPage } from "@/pages/management/fams/ModuleGroupsPage";
import { ModulesPage } from "@/pages/management/fams/ModulesPage";
import { PersonalProfilePage } from "@/pages/management/profile";
import { MyLearningPage } from "@/pages/management/learning";
import LearningCoursesEntry from "@/pages/management/learning/LearningCoursesEntry";
import CourseDetailPage from "@/pages/management/demo/course/CourseDetailPage";
import CourseEnrollmentsPage from "@/pages/management/demo/enrollment/CourseEnrollmentsPage";
import type { ComponentType } from "react";
import { buildEntityRoutes } from "./build-router";
import AuditLogPage from "@/pages/management/audit-log";
import LocationPage from "@/pages/management/rbac/location";
import RoleAccessRequestsPage from "@/pages/management/rbac/role-request";
import RoleDelegationsPage from "@/pages/management/rbac/role-delegation";
import { UserDetailPage } from "@/pages/management/rbac/user/pages/UserDetailPage";

export interface RouteConfig {
  path: string;
  component: ComponentType<any>;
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
  ...["certificates","unanswered-questions","lesson-reports","enrollment-logs"].map(path=>({path:`/${path}`,component:CourseResourcesPage,requiredPermission:"ADMIN_ACCESS"})),
  { path: "/fams/ho-so-ca-nhan-oi-mat-khau", component: PersonalProfilePage },
  { path: "/fams/ho-so-ca-nhan-doi-mat-khau", component: PersonalProfilePage },
  { path: "/fams/profile", component: PersonalProfilePage },
  { path: "/profile", component: PersonalProfilePage },

  // Courses & Enrollments routes
  { path: "/courses", component: LearningCoursesEntry },
  { path: "/courses/:id", component: CourseDetailPage },
  { path: "/course-enrollments", component: CourseEnrollmentsPage },
  { path: "/enrollments", component: CourseEnrollmentsPage },

  // My Learning routes
  { path: "/my-learning", component: MyLearningPage },
  { path: "/fams/my-learning", component: MyLearningPage },
  { path: "/learning", component: MyLearningPage },

  // Compatibility routes for old combined page
  { path: "/menu-groups", component: ModuleGroupsPage, requiredPermission: "MENU_READ" },
  { path: "/menus", component: ModulesPage, requiredPermission: "MENU_READ" },
  { path: "/fams/module-group-module", component: ModuleGroupsPage, requiredPermission: "MENU_READ" },
  { path: "/module-group-module", component: ModuleGroupsPage, requiredPermission: "MENU_READ" },

  // Independent Module Groups & Modules routes
  { path: "/module-groups", component: ModuleGroupsPage, requiredPermission: "MENU_READ" },
  { path: "/modules", component: ModulesPage, requiredPermission: "MENU_READ" },

  { path: "/dashboard", component: Dashboard, isModuleDriven: true },
  // RBAC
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
    path: "/locations",
    component: LocationPage,  
    requiredPermission: "LOCATION_READ",
  },
  {
    path: "/management/rbac/locations",
    component: LocationPage,
    requiredPermission: "LOCATION_READ",
  },
  {
    path: "/users/:id",
    component: UserDetailPage,
    requiredPermission: "USER_READ",
  },
  {
    path: "/role-permissions",
    component: RolePermissionMatrixPage,
    requiredPermissions: ["ROLE_READ", "PERMISSION_READ", "ROLE_UPDATE"],
    requireAll: true,
  },

  // EXAMS
  {
    path: "/exams",
    component: ExamManagementPage,
    requiredPermission: "EXAM_READ",
    isModuleDriven: true,
  },

  // TOPIC MARKS
  {
    path: "/topic-marks/gradebook-demo",
    component: TopicMarkGradebookDemoPage,
    requiredPermission: "STUDENT_SCORE_READ",
    isModuleDriven: true,
  },
  { path: "/student", component: StudentLandingPage, requiredPermission: "LEARNER_ACCESS" },
  { path: "/student/exams", component: StudentExamList, requiredPermission: "EXAM_READ", isModuleDriven: true },
  { path: "/teacher", component: TeacherLandingPage, requiredPermission: "ADMIN_ACCESS" },
  ...buildEntityRoutes(),

  { path: "/not-found-page", component: NotFoundPage, isPublic: true },
  { path: "/login", component: Login, isPublic: true },
  { path: "/logout", component: Logout, isPublic: true },
  { path: "/register", component: RegisterPage, isPublic: true },
  { path: "/forgot-password", component: ForgotPasswordPage, isPublic: true },
  { path: "/oauth2/redirect", component: OAuth2RedirectHandler, isPublic: true },
  { path: "/unauthorized", component: Unauthorized, isPublic: true },
  { path: "/admin/audit-log", component: AuditLogPage, isModuleDriven: true },
];