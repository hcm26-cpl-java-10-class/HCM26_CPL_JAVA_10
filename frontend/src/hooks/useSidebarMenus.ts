import { moduleApi, moduleGroupApi } from "@/api";
import { usePermissions } from "@/hooks/usePermissions";
import { isAuditAdmin } from "@/components/audit/auditAccess";
import type { ModuleDTO, ModuleGroupDTO, Pagination } from "@/types";
import {
    canAccessByPermission,
    getMovedMenuGroupName,
    isMenuGroupHiddenInMenu,
    isModuleHiddenInMenu,
    normalizeMenuGroupName,
    normalizeModulePath,
    normalizeRole,
    ADMIN_ROLE,
    STUDENT_ROLE,
} from "@/utils/rbac.utils";
import { resolveMenuPermission } from "@/router/menu-permission.utils";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

export type SidebarModule = ModuleDTO & {
    name?: string;

    hiddenInMenu?: boolean;

    menuGroupOverride?: string;
};

export type SidebarModuleGroup = ModuleGroupDTO & {
    modules: SidebarModule[];

    hiddenInMenu?: boolean;
};

// Display-only renames for menu group names (DB data is untouched).
const GROUP_NAME_OVERRIDES: Record<string, string> = {
    "Course Management": "Course Online",
    "COURSE_ONLINE": "Course Online",
    "Course Online": "Course Online",
};

const menuPagination: Pagination = {
    page: 0,
    size: 9999,
    sort: ["displayOrder,asc", "name,asc"],
};

const modulePagination: Pagination = {
    page: 0,
    size: 9999,
    sort: ["displayOrder,asc", "title,asc"],
};

export function useActiveModuleGroups(enabled = true) {
    const { activeRole, effectivePermissions, hasPermission, user } = usePermissions();
    const canSeeAuditLog = user ? isAuditAdmin(user.roles) : false;
    const permissionCacheKey = useMemo(
        () => [...effectivePermissions].sort().join("|"),
        [effectivePermissions],
    );

    return useQuery<SidebarModuleGroup[]>({
        queryKey: ["sidebar-menu", "active-module-groups", activeRole, permissionCacheKey, canSeeAuditLog],
        enabled: enabled && !!activeRole,
        /**
         * Keep the previous role's menu while the new role's menu is loading.
         * The App builds the module driven routes from this data: dropping it
         * for a frame sends the current URL to the catch-all 404 route right
         * after a role switch.
         */
        placeholderData: (previousData) => previousData,
        queryFn: async () => {
            const [groupPage, modulePage] = await Promise.all([
                moduleGroupApi.getPage(menuPagination, undefined, { ids: [], isActive: true }),
                moduleApi.getPage(modulePagination, undefined, { ids: [], isActive: true }),
            ]);

            const groups = groupPage.content ?? groupPage.items ?? [];
            const modules = (modulePage.content ?? modulePage.items ?? [])
                .map((module) => ({
                    ...module,
                    requiredPermission: resolveMenuPermission(module.url, module.requiredPermission),
                }))
                .filter((module) => {
                    const url = module.url ?? "";

                    // Audit Log is only for users who really have the ADMIN role
                    if (url === "/admin/audit-log" || url === "/admin/security") {
                        return canSeeAuditLog;
                    }

                    const isExcludedPath = [
                        "/management/project-templates",
                        "/management/project-teams",
                    ].some((path) => url.startsWith(path));

                    return (
                        !isExcludedPath &&
                        url !== "/tasks" && url !== "/management/tasks" &&
                        url !== "/team-allocation" &&
                        canAccessByPermission(module.requiredPermission, hasPermission)
                    );
                });

            const groupedModules = modules.reduce<Record<string, SidebarModule[]>>((acc, module) => {
                if (!module.moduleGroupId) return acc;

                if (!acc[module.moduleGroupId]) {
                    acc[module.moduleGroupId] = [];
                }

                const menuTitle = module.url === "/tasks"
                    ? "Tasks"
                    : ["/management/workspaces/candidates", "/workspaces/candidates"].includes(module.url ?? "")
                        ? "Workspace"
                        : module.title;

                acc[module.moduleGroupId].push({
                    ...module,
                    url: /^\/projects\/[^/]+\/milestones$/.test(module.url??"") ? "/milestones" : module.url,
                    title: menuTitle,
                    name: menuTitle,
                });
                return acc;
            }, {});

            const hasInvitationInDb = modules.some((m) => m.url === "/invitations");
            if (!hasInvitationInDb && canAccessByPermission("INVITATION_READ", hasPermission)) {
                let examGroup = groups.find(
                    (g) => (g.name || "").toLowerCase() === "exam management",
                );

                if (!examGroup) {
                    const fallbackGroup: ModuleGroupDTO = {
                        id: 9999,
                        name: "Exam Management",
                        description: "Exam Management Group",
                        displayOrder: 1,
                        isActive: true,
                    };
                    groups.push(fallbackGroup);
                    examGroup = fallbackGroup;
                }

                const groupId = String(examGroup.id ?? 9999);
                if (!groupedModules[groupId]) {
                    groupedModules[groupId] = [];
                }

                groupedModules[groupId].push({
                    id: 99999,
                    moduleGroupId: groupId,
                    title: "Invitations",
                    name: "Invitations",
                    url: "/invitations",
                    icon: "mail",
                    displayOrder: 2,
                    requiredPermission: "INVITATION_READ",
                    isActive: true,
                });
            }

            if (
                canAccessByPermission("PEO_TEAM_ALLOCATE", hasPermission) ||
                canAccessByPermission("PRJ_WORKSPACE_MANAGE", hasPermission)
            ) {
                const moduleGroup = groups.find(
                    (group) => (group.name ?? "").toLowerCase() === "project management",
                );
                const allocationModule: SidebarModule = {
                    id: 100001,
                    moduleGroupId: String(moduleGroup?.id ?? 100000),
                    title: "Project Team Allocation",
                    name: "Project Team Allocation",
                    url: "/team-allocation",
                    icon: "users",
                    displayOrder: 1,
                    requiredPermission: canAccessByPermission(
                        "PEO_TEAM_ALLOCATE",
                        hasPermission,
                    )
                        ? "PEO_TEAM_ALLOCATE"
                        : "PRJ_WORKSPACE_MANAGE",
                    isActive: true,
                };
                if (moduleGroup) {
                    const groupId = String(moduleGroup.id ?? "");
                    if (!groupedModules[groupId]) groupedModules[groupId] = [];
                    groupedModules[groupId].push(allocationModule);
                } else {
                    const fallbackGroup: ModuleGroupDTO = {
                        id: 100000,
                        name: "Project Management",
                        description: "Project and team allocation",
                        displayOrder: 1,
                        isActive: true,
                    };
                    groups.push(fallbackGroup);
                    groupedModules[String(fallbackGroup.id)] = [allocationModule];
                }
            }

            // US-09: the Project Template module is not seeded in the backend
            // yet, so expose the mock Explore Projects catalogue under the
            // "Project Management" tab for students.
            if (normalizeRole(activeRole) === STUDENT_ROLE) {
                const exploreUrl = "/student/projects/explore";
                const alreadyRegistered = modules.some((module) => module.url === exploreUrl);

                if (!alreadyRegistered) {
                    const exploreGroup = groups.find(
                        (group) => (group.name ?? "").toLowerCase() === "project management",
                    );
                    const exploreModule: SidebarModule = {
                        id: 100005,
                        moduleGroupId: String(exploreGroup?.id ?? 100000),
                        title: "Explore Projects",
                        name: "Explore Projects",
                        url: exploreUrl,
                        icon: "folder",
                        description: "Browse active project templates for your class",
                        displayOrder: 2,
                        isActive: true,
                    };

                    if (exploreGroup) {
                        const groupId = String(exploreGroup.id ?? "");
                        if (!groupedModules[groupId]) groupedModules[groupId] = [];
                        groupedModules[groupId].push(exploreModule);
                    } else {
                        const fallbackGroup: ModuleGroupDTO = {
                            id: 100000,
                            name: "Project Management",
                            description: "Project and team allocation",
                            displayOrder: 1,
                            isActive: true,
                        };
                        groups.push(fallbackGroup);
                        groupedModules[String(fallbackGroup.id)] = [exploreModule];
                    }
                }

                // US-10: team leaders assign the official project template to
                // their own DRAFT teams.
                const draftTeamUrl = "/student/draft-team";
                const draftTeamRegistered = modules.some(
                    (module) => module.url === draftTeamUrl,
                );

                if (!draftTeamRegistered) {
                    const draftTeamGroup = groups.find(
                        (group) => (group.name ?? "").toLowerCase() === "project management",
                    );
                    const draftTeamModule: SidebarModule = {
                        id: 100007,
                        moduleGroupId: String(draftTeamGroup?.id ?? 100000),
                        title: "Nhóm nháp của tôi",
                        name: "Nhóm nháp của tôi",
                        url: draftTeamUrl,
                        icon: "users",
                        description: "Assign the official project template to your draft team",
                        displayOrder: 3,
                        isActive: true,
                    };

                    if (draftTeamGroup) {
                        const groupId = String(draftTeamGroup.id ?? "");
                        if (!groupedModules[groupId]) groupedModules[groupId] = [];
                        groupedModules[groupId].push(draftTeamModule);
                    } else {
                        const fallbackGroup: ModuleGroupDTO = {
                            id: 100000,
                            name: "Project Management",
                            description: "Project and team allocation",
                            displayOrder: 1,
                            isActive: true,
                        };
                        groups.push(fallbackGroup);
                        groupedModules[String(fallbackGroup.id)] = [draftTeamModule];
                    }
                }

                // Live Interview landing page for students (Join by Code/Link + invited sessions).
                const studentInterviewUrl = "/student/interviews";
                const studentInterviewRegistered = modules.some(
                    (module) => module.url === studentInterviewUrl,
                );
                if (!studentInterviewRegistered && canAccessByPermission("EXAM_TAKE", hasPermission)) {
                    let studentGroup = groups.find(
                        (group) => (group.name ?? "").toLowerCase() === "student",
                    );
                    if (!studentGroup) {
                        studentGroup = {
                            id: 100008,
                            name: "Student",
                            description: "Student portal",
                            displayOrder: 2,
                            isActive: true,
                        };
                        groups.push(studentGroup);
                    }
                    const studentGroupId = String(studentGroup.id ?? 100008);
                    if (!groupedModules[studentGroupId]) groupedModules[studentGroupId] = [];
                    if (!groupedModules[studentGroupId].some((m) => m.url === studentInterviewUrl)) {
                        groupedModules[studentGroupId].push({
                            id: 100008,
                            moduleGroupId: studentGroupId,
                            title: "Live Interviews",
                            name: "Live Interviews",
                            url: studentInterviewUrl,
                            icon: "video",
                            description: "Join live interviews by code or view your scheduled interviews",
                            displayOrder: 3,
                            requiredPermission: "EXAM_TAKE",
                            isActive: true,
                        });
                    }
                }
            }

            let projectGroup = groups.find(
                (group) => (group.name ?? "").toLowerCase() === "project management",
            );

            if (!projectGroup) {
                projectGroup = {
                    id: 100000,
                    name: "Project Management",
                    description: "Project management workspace",
                    displayOrder: 1,
                    isActive: true,
                };
                groups.push(projectGroup);
            }

            const projectGroupId = String(projectGroup.id ?? 100000);
            if (!groupedModules[projectGroupId]) {
                groupedModules[projectGroupId] = [];
            }

            if (!modules.some((module) => module.url === "/management/alerts") && hasPermission("PROJECT_ALERT_READ")) {
                groupedModules[projectGroupId].push({
                    id: 100005, moduleGroupId: projectGroupId, title: "Alerts", name: "Alerts",
                    url: "/management/alerts", icon: "bell", displayOrder: 6,
                    requiredPermission: "PROJECT_ALERT_READ", isActive: true,
                });
            }

            // US-GIT-001: Git Integration hub (no Module row is seeded for it yet).
            if (
                !modules.some((module) => module.url === "/git-integration") &&
                (hasPermission("GIT_INTEGRATION_READ") || hasPermission("GIT_INTEGRATION_MANAGE"))
            ) {
                groupedModules[projectGroupId].push({
                    id: 100008, moduleGroupId: projectGroupId, title: "Git Integration", name: "Git Integration",
                    url: "/git-integration", icon: "git-branch", displayOrder: 5.5,
                    requiredPermission: hasPermission("GIT_INTEGRATION_READ") ? "GIT_INTEGRATION_READ" : "GIT_INTEGRATION_MANAGE",
                    isActive: true,
                });
            }

            if (!modules.some((module) => module.url === "/project-board")) {
                groupedModules[projectGroupId].push({
                    id: 100004,
                    moduleGroupId: projectGroupId,
                    title: "Kanban Board",
                    name: "Kanban Board",
                    url: "/project-board",
                    icon: "layers",
                    displayOrder: 2.5,
                    isActive: true,
                });
            }

            const projectWorkspaceModules: SidebarModule[] = [
                {
                    id: 100002,
                    moduleGroupId: projectGroupId,
                    title: "Milestones",
                    name: "Milestones",
                    url: "/milestones",
                    requiredPermission: "MILESTONE_READ",
                    icon: "bookmark",
                    displayOrder: 3,
                    isActive: true,
                },
                {
                    id: 100003,
                    moduleGroupId: projectGroupId,
                    title: "Rubrics",
                    name: "Rubrics",
                    url: "/rubrics",
                    icon: "file-text",
                    displayOrder: 4,
                    isActive: true,
                },
            ];

            for (const projectModule of projectWorkspaceModules) {
                if (!canAccessByPermission(projectModule.requiredPermission,hasPermission)) continue;
                const alreadyExists = modules.some((module) => module.url === projectModule.url)
                    || groupedModules[projectGroupId].some((module) => module.url === projectModule.url);

                if (!alreadyExists) {
                    groupedModules[projectGroupId].push(projectModule);
                }
            }

            // US-07 / US-08: `/project-template-versions` is rendered as an entity
            // route, which is module driven - the menu row is what makes the path
            // reachable at all. The backend `@ResourceMenu` on the snapshot entity
            // seeds that row, but databases created before the annotation existed
            // never receive it, so the button is injected here to keep it visible
            // for ADMIN and STUDENT.
            const templateVersionUrl = "/project-template-versions";
            const canBrowseTemplateVersions =
                normalizeRole(activeRole) === ADMIN_ROLE ||
                normalizeRole(activeRole) === STUDENT_ROLE ||
                canAccessByPermission("PROJECT_TEMPLATE_VERSION_READ", hasPermission);
            const hasTemplateVersionMenu =
                modules.some((module) => module.url === templateVersionUrl) ||
                groupedModules[projectGroupId].some((module) => module.url === templateVersionUrl);

            if (canBrowseTemplateVersions && !hasTemplateVersionMenu) {
                groupedModules[projectGroupId].push({
                    id: 100006,
                    moduleGroupId: projectGroupId,
                    title: "Project Template Versions",
                    name: "Project Template Versions",
                    url: templateVersionUrl,
                    icon: "layers",
                    description: "Create, version and publish project templates",
                    displayOrder: 4.5,
                    isActive: true,
                });
            }

            // Ensure Workspace Candidate menu is available for testing even when backend menu table is not yet updated
            const hasWorkspaceMenu = modules.some(
                (m) => m.url === "/management/workspaces/candidates" || m.url === "/workspaces/candidates",
            );
            if (!hasWorkspaceMenu && canAccessByPermission("WORKSPACE_READ", hasPermission)) {
                groupedModules[projectGroupId].push({
                    id: 99998,
                    moduleGroupId: projectGroupId,
                    title: "Workspace",
                    name: "Workspace",
                    url: "/management/workspaces/candidates",
                    icon: "folder",
                    displayOrder: 999,
                    requiredPermission: "WORKSPACE_READ",
                    isActive: true,
                });
            }

            const movedModules: SidebarModule[] = [];
            const movedUrls = new Set<string>();

            for (const group of groups) {
                const groupId = String(group.id ?? "");
                const groupMods = groupedModules[groupId] ?? [];

                for (const module of groupMods) {
                    const targetGroupName = getMovedMenuGroupName(module.url, activeRole);

                    if (!targetGroupName) continue;

                    const targetGroup = groups.find(
                        (g) => normalizeMenuGroupName(g.name) === normalizeMenuGroupName(targetGroupName),
                    );

                    if (!targetGroup) continue;

                    movedUrls.add(normalizeModulePath(module.url));
                    movedModules.push({
                        ...module,
                        moduleGroupId: String(targetGroup.id ?? ""),
                        menuGroupOverride: targetGroup.name,
                    });
                }
            }

            if (movedUrls.size > 0) {
                for (const group of groups) {
                    const groupId = String(group.id ?? "");
                    const groupMods = groupedModules[groupId] ?? [];

                    groupedModules[groupId] = groupMods.filter(
                        (m) => !movedUrls.has(normalizeModulePath(m.url)),
                    );
                }

                for (const moved of movedModules) {
                    const targetGroupId = String(moved.moduleGroupId ?? "");
                    if (!targetGroupId) continue;

                    if (!groupedModules[targetGroupId]) {
                        groupedModules[targetGroupId] = [];
                    }

                    if (groupedModules[targetGroupId].some((m) => m.url === moved.url)) {
                        continue;
                    }

                    groupedModules[targetGroupId].push(moved);
                }
            }

            return groups
                .map((group) => ({
                    ...group,
                    name: (group.name && GROUP_NAME_OVERRIDES[group.name]) || group.name,
                    modules: groupedModules[group.id ?? ""] ?? [],
                }))
                .map((group) => {
                    const groupId = String(group.id ?? "");
                    const groupMods = (groupedModules[groupId] ?? [])
                        .map((module) => ({
                            ...module,
                            hiddenInMenu:
                                module.hiddenInMenu ||
                                isModuleHiddenInMenu(module.url, activeRole) ||
                                isMenuGroupHiddenInMenu(group.name, activeRole),
                        }))
                        .sort(
                            (a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0),
                        );
                    if ((group.name ?? "").toLowerCase() === "project management") {
                        const boardIndex = groupMods.findIndex((module) => module.url === "/project-board");
                        const backlogIndex = groupMods.findIndex((module) => module.url === "/sprint-backlogs");
                        if (boardIndex >= 0 && backlogIndex >= 0 && boardIndex !== backlogIndex + 1) {
                            const [boardModule] = groupMods.splice(boardIndex, 1);
                            groupMods.splice(backlogIndex + (boardIndex < backlogIndex ? 0 : 1), 0, boardModule);
                        }
                    }
                    return {
                        ...group,
                        modules: groupMods,
                        hiddenInMenu: isMenuGroupHiddenInMenu(group.name, activeRole),
                    };
                })
                .filter((group) => group.modules.length > 0);
        },
        staleTime: 5 * 60 * 1000,
    });
}