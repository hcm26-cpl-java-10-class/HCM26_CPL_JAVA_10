import { configureStore } from "@reduxjs/toolkit";
import { render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { describe, expect, it, beforeEach } from "vitest";
import { RoleSwitchProvider, useRoleSwitch } from "@/contexts/RoleSwitchContext";
import authReducer from "@/store/slices/auth/authSlice";

function RoleProbe() {
  const { activeRole, availableRoles } = useRoleSwitch();
  return <output>{JSON.stringify({ activeRole, availableRoles })}</output>;
}

function renderRoleState(role: string, permissions: string[]) {
  const authState = authReducer(undefined, { type: "test/init" });
  const store = configureStore({
    reducer: { auth: authReducer },
    preloadedState: {
      auth: {
        ...authState,
        isAuthenticated: true,
        role,
        roles: [role],
        permissions,
      },
    },
  });

  return render(
    <Provider store={store}>
      <RoleSwitchProvider>
        <RoleProbe />
      </RoleSwitchProvider>
    </Provider>,
  );
}

describe("RoleSwitchProvider", () => {
  beforeEach(() => localStorage.removeItem("viewRole"));

  it("uses the authenticated role when its permissions do not imply an account view", () => {
    renderRoleState("TEACHER", ["MENU_READ", "EXAM_READ"]);

    expect(screen.getByText('{"activeRole":"TEACHER","availableRoles":["TEACHER"]}')).toBeInTheDocument();
  });

  it("keeps permission-derived account views alongside the authenticated role", () => {
    renderRoleState("ADMIN", ["ADMIN_ACCESS", "LEARNER_ACCESS"]);

    expect(screen.getByText('{"activeRole":"ADMIN","availableRoles":["ADMIN","STUDENT"]}')).toBeInTheDocument();
  });
});
