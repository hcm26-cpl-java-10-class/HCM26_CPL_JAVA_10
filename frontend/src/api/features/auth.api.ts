import axiosInstance from "../axios";
import { normalizeAuthRolePayload } from "@/utils/rbac.utils";
import {
    type ForgotPasswordEmailRequest,
    type ChangePasswordRequest,
    type ForgotPasswordRequest,
    type LoginRequest,
    type LoginResult,
    type LoginResponse,
    type RegisterRequest,
    type UserSessionDTO,
    type TwoFactorRequiredResponse,
} from "../../types/features/auth";

interface BackendAuthenticationResponse {
    accessToken?: string;
    email?: string;
    firstName?: string;
    lastName?: string;
    role?: string;
    roles?: string[];
    permissions?: string[];
    rolePermissions?: Record<string, string[]>;
    mustChangePassword?: boolean;
    twoFactorRequired?: boolean;
}

export interface TwoFactorSetupResponse {
    otpAuthUri: string;
    qrCodeDataUri: string;
    manualEntryKey: string;
}

export interface TwoFactorEnableResponse {
    recoveryCodes: string[];
    notificationSent: boolean;
}

const AUTH_STORAGE_KEYS = [
    "token",
    "email",
    "firstName",
    "lastName",
    "role",
    "roles",
    "permissions",
    "rolePermissions",
    "viewRole",
    "mustChangePassword",
];

const mapAuthResponse = (data: BackendAuthenticationResponse): LoginResponse => {
    if (!data.accessToken || !data.email) {
        throw new Error("The authentication response is incomplete.");
    }
    const normalized = normalizeAuthRolePayload({
        role: data.role,
        roles: data.roles,
        permissions: data.permissions,
        rolePermissions: data.rolePermissions,
    });

    return {
        token: data.accessToken,
        email: data.email,
        firstName: data.firstName ?? "",
        lastName: data.lastName ?? "",
        role: normalized.role,
        roles: normalized.roles,
        permissions: normalized.permissions,
        rolePermissions: normalized.rolePermissions,
        mustChangePassword: data.mustChangePassword === true,
    };
};

const clearAuthStorage = () => {
    AUTH_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
};

export const authApi = {
    login: async (credentials: LoginRequest): Promise<LoginResult> => {
        const response = await axiosInstance.post<BackendAuthenticationResponse>("/auth/login", {
            email: credentials.email,
            password: credentials.password,
        });
        if (response.data.twoFactorRequired === true) {
            return { twoFactorRequired: true } satisfies TwoFactorRequiredResponse;
        }
        return mapAuthResponse(response.data);
    },

    verifyTwoFactorLogin: async (code: string): Promise<LoginResponse> => {
        const response = await axiosInstance.post<BackendAuthenticationResponse>("/2fa/verify", { code });
        return mapAuthResponse(response.data);
    },

    getTwoFactorStatus: async (): Promise<{ enabled: boolean }> => {
        const response = await axiosInstance.get<{ enabled: boolean }>("/2fa/status");
        return response.data;
    },

    setupTwoFactor: async (): Promise<TwoFactorSetupResponse> => {
        const response = await axiosInstance.post<TwoFactorSetupResponse>("/2fa/setup");
        return response.data;
    },

    enableTwoFactor: async (code: string): Promise<TwoFactorEnableResponse> => {
        const response = await axiosInstance.post<TwoFactorEnableResponse>("/2fa/enable", { code });
        return response.data;
    },

    disableTwoFactor: async (password: string, code: string): Promise<void> => {
        await axiosInstance.post("/2fa/disable", { password, code });
    },

    regenerateTwoFactorRecoveryCodes: async (password: string, code: string): Promise<string[]> => {
        const response = await axiosInstance.post<{ recoveryCodes: string[] }>(
            "/2fa/recovery-codes/regenerate",
            { password, code },
        );
        return response.data.recoveryCodes;
    },

    refreshSession: async (): Promise<LoginResponse> => {
        const response = await axiosInstance.post<BackendAuthenticationResponse>("/auth/refresh", {}, {
            timeout: 10_000,
        });
        return mapAuthResponse(response.data);
    },

    logout: async () => {
        try {
            await axiosInstance.post("/auth/logout");
        } finally {
            clearAuthStorage();
        }
    },

    register: async (data: RegisterRequest): Promise<void> => {
        await axiosInstance.post("/auth/register", data);
    },

    resendVerification: async (email: string): Promise<void> => {
        await axiosInstance.post("/auth/resend-verification", null, {
            params: { email },
        });
    },

    forgotPassword: async (data: ForgotPasswordEmailRequest): Promise<void> => {
        await axiosInstance.post("/auth/forgot-password", { email: data.email });
    },

    changePassword: async (data: ChangePasswordRequest): Promise<void> => {
        await axiosInstance.patch("/account/password", {
            currentPassword: data.currentPassword,
            newPassword: data.newPassword,
        });
    },

    listSessions: async (): Promise<UserSessionDTO[]> => {
        const response = await axiosInstance.get<UserSessionDTO[]>("/auth/sessions");
        return response.data;
    },

    revokeSession: async (sessionId: string): Promise<void> => {
        await axiosInstance.delete(`/auth/sessions/${encodeURIComponent(sessionId)}`);
    },

    revokeOtherSessions: async (): Promise<{ revokedCount: number }> => {
        const response = await axiosInstance.post<{ revokedCount: number }>("/auth/sessions/revoke-others");
        return response.data;
    },

    revokeUserSessions: async (userId: number): Promise<void> => {
        await axiosInstance.post(`/users/${userId}/revoke-sessions`);
    },

    resetPassword: async (data: ForgotPasswordRequest): Promise<void> => {
        await axiosInstance.patch("/auth/reset-password", {
            token: data.token,
            newPassword: data.newPassword,
        });
    },
};
