import { useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import { LogOutIcon, type LucideIcon } from "lucide-react";
import { authApi } from "@/api/features/auth.api";
import { iconMap } from "@/components/datatable/iconMap";
import { TooltipWrapper } from "@/components/datatable/common/TooltipWrapper";
import { NavMain } from "@/components/layout/NavMain";
import { Button } from "@/components/ui/button";
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarHeader,
    useSidebar,
} from "@/components/ui/sidebar";
import { useActiveModuleGroups } from "@/hooks/useSidebarMenus";
import { setLogout } from "@/store/slices/auth/authSlice";
import type { RootState } from "@/store/store";

type NavItem = {
    title: string;
    url: string;
    icon: LucideIcon;
    isActive?: boolean;
};

export function SidebarMenu() {
    const dispatch = useDispatch();
    const location = useLocation();
    const navigate = useNavigate();
    const { toggleSidebar, state } = useSidebar();
    const { data: moduleGroups = [] } = useActiveModuleGroups();
    const canManageCourse = useSelector(
        (state: RootState) =>
            state.auth.permissions.includes("ADMIN_ACCESS") &&
            state.auth.permissions.includes("COURSE_READ"),
    );
    const navGroups = useMemo(() => {
        const resolveIcon = (iconName?: string): LucideIcon => {
            const key: keyof typeof iconMap =
                iconName && iconName in iconMap ? (iconName as keyof typeof iconMap) : "menu";
            return iconMap[key];
        };

        const consolidatedGroups: typeof moduleGroups = [];
        let trainingGroup: (typeof moduleGroups)[number] | null = null;

        for (const group of moduleGroups) {
            const name = (group.name ?? "").toLowerCase();
            const isTraining =
                name.includes("training") ||
                name.includes("lms") ||
                group.modules.some((module) =>
                    ["/subjects", "/programs", "/classes"].includes(module.url ?? ""),
                );
            if (!isTraining) {
                consolidatedGroups.push(group);
                continue;
            }

            if (!trainingGroup) {
                trainingGroup = {
                    ...group,
                    id: group.id ?? 99999,
                    name: "Training Management",
                    modules: [...group.modules],
                };
                consolidatedGroups.push(trainingGroup);
                continue;
            }

            const existingUrls = new Set(trainingGroup.modules.map((module) => module.url));
            for (const module of group.modules) {
                if (!existingUrls.has(module.url)) {
                    trainingGroup.modules.push(module);
                    existingUrls.add(module.url);
                }
            }
        }

        const groups = consolidatedGroups
            .map((group) => {
                const name = group.name ?? "Menu";
                const items: NavItem[] = group.modules
                    .filter((module) => {
                        const url = module.url?.replace(/\/+$/, "") ?? "";
                        return (
                            !!module.url &&
                            !module.hiddenInMenu &&
                            ![
                                "/project-board",
                                "/project-template-versions",
                                "/enrollments",
                                "/class-setup",
                            ].includes(url)
                        );
                    })
                    .map((module) => {
                        const url =
                            module.url === "/menu-groups"
                                ? "/module-groups"
                                : module.url === "/menus"
                                  ? "/modules"
                                  : module.url ?? "#";
                        const isActive =
                            location.pathname === url ||
                            location.pathname.startsWith(`${url}/`);
                        return {
                            title: module.title ?? "Untitled",
                            url,
                            icon: resolveIcon(module.icon),
                            isActive,
                        };
                    });

                return {
                    id: group.id ?? name,
                    name,
                    items,
                };
            })
            .filter((group) => group.items.length > 0);

        if (canManageCourse) {
            const courseGroup = groups.find(
                (group) => group.name === "Course Management" || group.name === "Course Online",
            );
            if (courseGroup) {
                courseGroup.items = [
                    {
                        title: "Courses",
                        url: "/courses",
                        icon: resolveIcon("graduation-cap"),
                        isActive: location.pathname === "/courses",
                    },
                    {
                        title: "Enrollments",
                        url: "/course-enrollments",
                        icon: resolveIcon("bar-chart"),
                        isActive:
                            location.pathname === "/course-enrollments" ||
                            location.pathname === "/enrollments",
                    },
                ];
            }
        }

        for (const group of groups) {
            if (group.name === "Course Management" || group.name === "Course Online") {
                group.items = group.items.filter((item) =>
                    ["/courses", "/course-enrollments", "/enrollments"].includes(item.url),
                );
            }
        }

        const accessRequestsItem: NavItem = {
            title: "Access Requests",
            url: "/role-requests",
            icon: resolveIcon("shield-check"),
            isActive: location.pathname === "/role-requests",
        };
        const roleDelegationsItem: NavItem = {
            title: "Role Delegations",
            url: "/role-delegations",
            icon: resolveIcon("shield-check"),
            isActive: location.pathname === "/role-delegations",
        };
        const rbacGroup = groups.find((group) => group.name.toLowerCase() === "rbac management");
        if (rbacGroup) {
            const additionalItems = [accessRequestsItem, roleDelegationsItem].filter(
                (newItem) => !rbacGroup.items.some((item) => item.url === newItem.url),
            );
            if (additionalItems.length > 0) {
                rbacGroup.items.push(...additionalItems);
            }
        } else {
            groups.push({
                id: "rbac-management-access-requests",
                name: "RBAC Management",
                items: [accessRequestsItem, roleDelegationsItem],
            });
        }

        const seenUrls = new Set<string>();
        for (const group of groups) {
            group.items = group.items.filter((item) => {
                if (seenUrls.has(item.url)) return false;
                seenUrls.add(item.url);
                return true;
            });
        }

        return groups;
    }, [canManageCourse, location.pathname, moduleGroups]);

    return (
        <Sidebar variant="inset" collapsible="icon">
            <SidebarHeader className="py-3 px-0">
                <Button
                    type="button"
                    variant="ghost"
                    onClick={toggleSidebar}
                    className="flex h-auto w-full min-w-0 items-center justify-start gap-3 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
                >
                    <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-blue-800 text-sm font-semibold text-white">
                        RB
                    </div>
                    {state === "expanded" && (
                        <span className="truncate text-lg font-bold text-blue-800 dark:text-blue-400">
                            RBAC System
                        </span>
                    )}
                </Button>
            </SidebarHeader>

            <SidebarContent>
                {navGroups.map((group) => (
                    <NavMain
                        key={group.id}
                        title={group.name}
                        items={group.items}
                        sidebarState={state}
                    />
                ))}
            </SidebarContent>

            <SidebarFooter className="flex flex-row items-center gap-2 p-4 text-xs text-muted-foreground group-data-[collapsible=icon]:justify-center">
                {state === "expanded" && <span className="flex-1 truncate">RBAC System v1.0</span>}
                <TooltipWrapper content="Logout">
                    <Button
                        size="icon"
                        variant="ghost"
                        onClick={async () => {
                            try {
                                await authApi.logout();
                            } finally {
                                dispatch(setLogout());
                                navigate("/login");
                            }
                        }}
                    >
                        <LogOutIcon className="size-4" />
                    </Button>
                </TooltipWrapper>
            </SidebarFooter>
        </Sidebar>
    );
}
