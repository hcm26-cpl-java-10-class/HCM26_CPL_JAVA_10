import type { RootState } from "@/store/store";
import {
  availableAccountViews,
  normalizeRole,
  uniqueRoles,
} from "@/utils/rbac.utils";
import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";

interface RoleSwitchContextType {
  viewRole: string | null;
  activeRole: string | null;
  availableRoles: string[];
  isPreviewMode: boolean;
  setViewRole: (role: string | null) => void;
}

const VIEW_ROLE_STORAGE_KEY = "viewRole";

const RoleSwitchContext = createContext<RoleSwitchContextType | undefined>(
  undefined,
);

export const RoleSwitchProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { isAuthenticated, role, roles, permissions } = useSelector(
    (state: RootState) => state.auth,
  );

  const [viewRole, setViewRoleState] = useState<string | null>(() => {
    const storedRole = localStorage.getItem(VIEW_ROLE_STORAGE_KEY);
    const normalizedRole = normalizeRole(storedRole);
    return normalizedRole || null;
  });

  const availableRoles = useMemo(
    () => {
      const assignedRoles = uniqueRoles(roles, role);
      return [
        ...assignedRoles,
        ...availableAccountViews(permissions).filter(
          (availableRole) => !assignedRoles.includes(availableRole),
        ),
      ];
    },
    [permissions, role, roles],
  );

  useEffect(() => {
    if (!isAuthenticated) {
      setViewRoleState(null);
      localStorage.removeItem(VIEW_ROLE_STORAGE_KEY);
      return;
    }

    setViewRoleState((currentViewRole) => {
      if (!currentViewRole || availableRoles.includes(currentViewRole)) {
        return currentViewRole;
      }

      localStorage.removeItem(VIEW_ROLE_STORAGE_KEY);
      return null;
    });
  }, [availableRoles, isAuthenticated]);

  const setViewRole = (nextRole: string | null) => {
    const normalizedRole = normalizeRole(nextRole);

    if (!normalizedRole) {
      setViewRoleState(null);
      localStorage.removeItem(VIEW_ROLE_STORAGE_KEY);
      return;
    }

    if (!availableRoles.includes(normalizedRole)) {
      return;
    }

    setViewRoleState(normalizedRole);
    localStorage.setItem(VIEW_ROLE_STORAGE_KEY, normalizedRole);
  };

  const activeRole = viewRole && availableRoles.includes(viewRole) ? viewRole : availableRoles[0] || null;
  const isPreviewMode = false;

  return (
    <RoleSwitchContext.Provider
      value={{
        viewRole,
        activeRole,
        availableRoles,
        isPreviewMode,
        setViewRole,
      }}
    >
      {children}
    </RoleSwitchContext.Provider>
  );
};

export const useRoleSwitch = () => {
  const ctx = useContext(RoleSwitchContext);
  if (!ctx) throw new Error("useRoleSwitch must be used inside provider");
  return ctx;
};
