import { useSelector } from "react-redux";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AuthProvider } from "./contexts/AuthContext";
import { RoleSwitchProvider } from "./contexts/RoleSwitchContext";
import { CourseProvider } from "./contexts/CourseContext";
import { usePermissions } from "./hooks/usePermissions";
import { useActiveModuleGroups } from "./hooks/useSidebarMenus";
import { NotFoundRedirect } from "./pages/error/NotFoundRedirect";
import { routes } from "./router/component-registry";
import type { RootState } from "./store/store";
import { getHomePathByRole } from "./utils/rbac.utils";

function AppRoutes() {
    const { isAuthenticated, permissions } = useSelector((state: RootState) => state.auth);
    const { activeRole } = usePermissions();
    const { data: moduleGroups = [] } = useActiveModuleGroups(isAuthenticated);

    const homePath = isAuthenticated ? getHomePathByRole(activeRole, permissions) : "/login";

    const componentRegistry = Object.fromEntries(routes.map((route) => [route.path, route]));
    const menuPaths = new Set(moduleGroups.flatMap((group) => group.modules.map((module) => module.url)));
    const staticRoutes = routes.filter((route) => !route.isModuleDriven && !menuPaths.has(route.path));

    return (
        <Routes>
            {/* Root redirect */}
            <Route path="/" element={<Navigate to={homePath} replace />} />

            {/* Dynamic routes from backend Module table */}
            {moduleGroups.flatMap((group) =>
                group.modules.map((m) => {
                    if (!m.url) return null;
                    const registered = componentRegistry[m.url];
                    const Component = registered?.component;

                    if (!Component) {
                        return (
                            <Route
                                key={`missing-${m.id ?? m.url}`}
                                path={m.url}
                                element={<Navigate to="/not-found-page" replace />}
                            />
                        );
                    }

                    return (
                        <Route
                            key={m.id}
                            path={m.url}
                            element={
                                <ProtectedRoute
                                    requiredPermission={m.requiredPermission ?? registered.requiredPermission}
                                    requiredPermissions={registered.requiredPermissions}
                                    requireAll={registered?.requireAll}
                                >
                                    <Component />
                                </ProtectedRoute>
                            }
                        />
                    );
                }),
            )}

            {/* Static routes from componentRegistry */}
            {staticRoutes.map((route, index) => {
                const Component = route.component;

                if (route.isPublic) {
                    return <Route key={index} path={route.path} element={<Component />} />;
                }

                return (
                    <Route
                        key={index}
                        path={route.path}
                        element={
                            <ProtectedRoute
                                requiredPermission={route.requiredPermission}
                                requiredPermissions={route.requiredPermissions}
                                requireAll={route.requireAll}
                            >
                                <Component />
                            </ProtectedRoute>
                        }
                    />
                );
            })}

            {/* Catch all */}
            <Route path="*" element={<NotFoundRedirect />} />
        </Routes>
    );
}

function App() {
    return (
        <BrowserRouter>
            <Toaster
                duration={1500}
                position="top-right"
                richColors
                toastOptions={{
                    className: "p-4",
                }}
            />
            <AuthProvider>
                <RoleSwitchProvider>
                    <CourseProvider>
                        <AppRoutes />
                    </CourseProvider>
                </RoleSwitchProvider>
            </AuthProvider>
        </BrowserRouter>
    );
}

export default App;
