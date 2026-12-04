import React, { useEffect, useState } from "react";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { motion } from "motion/react";
import { FcGoogle } from "react-icons/fc";
import { useDispatch } from "react-redux";
import { setLogin } from "@/store/slices/auth/authSlice";
import { authApi } from "@/api/features/auth.api";
import axios from "axios";
import { Eye, EyeOff } from "lucide-react";
import { getHomePathByRole, resolveEffectivePermissions } from "@/utils/rbac.utils";
import { useRoleSwitch } from "@/contexts/RoleSwitchContext";
import type { LoginResponse } from "@/types/features/auth";

const URL_LOGIN_WITH_GOOGLE =
    import.meta.env.VITE_API_URL_FOR_GOOGLE || "http://localhost:8080/oauth2/authorization/google";

const getOAuthErrorMessage = (errorParam: string | null): string => {
    switch (errorParam) {
        case "google_auth_failed":
            return "Google sign-in failed. Please try again.";
        case "google_token_missing":
            return "Google sign-in did not return an access token.";
        case "google_token_invalid":
            return "Google sign-in returned an invalid token.";
        case "true":
            return "Unable to complete sign-in. Please try again.";
        default:
            return "";
    }
};

const getLoginErrorMessage = (message: string | undefined, status: number | undefined): string => {
    if (status === undefined) {
        return "Cannot reach the backend. Check that it is running and that VITE_API_URL points to it.";
    }

    if (
        message === "Email hoặc mật khẩu không chính xác" ||
        message === "Invalid email or password" ||
        (status === 401 && !message)
    ) {
        return "Email or password is incorrect.";
    }

    if (message?.startsWith("Your account is temporarily locked.")) {
        const remainingMinutes = message.match(/about\s+(\d+)\s+minute/)?.[1];
        return remainingMinutes
            ? `Your account is temporarily locked. Please try again in about ${remainingMinutes} minute(s), or contact an administrator for help.`
            : "Your account is temporarily locked. Please try again later or contact an administrator for help.";
    }

    if (message?.startsWith("Your account has been locked after repeated failed sign-in attempts.")) {
        return "Your account has been locked after repeated failed sign-in attempts. Contact an administrator to unlock it.";
    }

    if (message === "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên." || message === "Account is locked") {
        return "Your account is locked. Please contact an administrator.";
    }

    return message || "Unable to sign in. Please try again.";
};

export const Login: React.FC = () => {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [isRememberedMe, setIsRememberedMe] = useState<boolean>(false);
    const [error, setError] = useState("");
    const [failedLoginAttempts, setFailedLoginAttempts] = useState(0);
    const [isLoading, setIsLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [twoFactorRequired, setTwoFactorRequired] = useState(false);
    const [twoFactorCode, setTwoFactorCode] = useState("");
    const [useRecoveryCode, setUseRecoveryCode] = useState(false);
    const [attemptsRemaining, setAttemptsRemaining] = useState<number | null>(null);
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const isOAuthTwoFactor = searchParams.get("twoFactorRequired") === "true";
    const isTwoFactorStep = twoFactorRequired || isOAuthTwoFactor;
    const dispatch = useDispatch();
    const { setViewRole } = useRoleSwitch();

    const navigateAfterLogin = (res: LoginResponse) => {
        if (res.mustChangePassword) {
            navigate("/change-password", { replace: true });
            return;
        }

        const pendingRedirect = sessionStorage.getItem("post_login_redirect");
        sessionStorage.removeItem("post_login_redirect");
        const isSafeInterviewJoinRedirect =
            typeof pendingRedirect === "string" &&
            /^\/interviews\/join\?code=[A-Za-z0-9_-]{1,32}$/.test(pendingRedirect);

        if (isSafeInterviewJoinRedirect) {
            navigate(pendingRedirect, { replace: true });
            return;
        }

        navigate(
            getHomePathByRole(
                res.role,
                resolveEffectivePermissions(res.role, res.rolePermissions, res.permissions),
            ),
            { replace: true },
        );
    };

    useEffect(() => {
        const oauthErrorMessage = getOAuthErrorMessage(searchParams.get("error"));
        if (oauthErrorMessage) {
            setError(oauthErrorMessage);
        }
    }, [searchParams]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        setIsLoading(true);
        try {
            if (isTwoFactorStep) {
                const res = await authApi.verifyTwoFactorLogin(twoFactorCode.trim());
                setViewRole(null);
                dispatch(setLogin(res));
                navigateAfterLogin(res);
                return;
            }

            const result = await authApi.login({
                email: email.trim(),
                password: password.trim(),
                isRememberedMe,
            });
            if ("twoFactorRequired" in result) {
                setTwoFactorRequired(true);
                setTwoFactorCode("");
                setAttemptsRemaining(null);
                return;
            }
            const res = result;
            setFailedLoginAttempts(0);
            sessionStorage.removeItem("suspicious-login-reminder-shown");
            setViewRole(null);
            dispatch(setLogin(res));
            navigateAfterLogin(res);
        } catch (err) {
            if (axios.isAxiosError(err)) {
                const backendMsg = err.response?.data?.message;
                const remaining = err.response?.data?.attemptsRemaining;
                setAttemptsRemaining(typeof remaining === "number" ? remaining : null);

                setError(getLoginErrorMessage(backendMsg, err.response?.status));
                if (err.response?.status === 401) {
                    setFailedLoginAttempts((attempts) => attempts + 1);
                } else if (err.response?.status === 403) {
                    setFailedLoginAttempts(0);
                }
            } else if (err instanceof Error) {
                setError(err.message);
            } else {
                setError("An unexpected error occurred!");
            }
        } finally {
            setIsLoading(false);
        }
    };

    const handleIsRememberMe = (checked: boolean) => {
        setIsRememberedMe(checked);
    };

    const handleGoogleLogin = async () => {
        setIsLoading(true);
        setError("");
        window.location.href = URL_LOGIN_WITH_GOOGLE;
    };

    const handleBackFromTwoFactor = () => {
        setTwoFactorRequired(false);
        setTwoFactorCode("");
        setAttemptsRemaining(null);
        setError("");
        if (isOAuthTwoFactor) {
            navigate("/login", { replace: true });
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-background p-4">
            <div className="fixed right-4 top-4 z-50"><LanguageSwitcher /></div>
            <motion.div
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 1.0, ease: "easeOut" }}
                className="max-w-md w-full border rounded-xl shadow-lg p-8 bg-card text-card-foreground"
            >
                <div className="space-y-2 text-center mb-8">
                    <h2 className="text-3xl font-bold tracking-tight">
                        {isTwoFactorStep ? "Two-factor verification" : "Welcome back!"}
                    </h2>
                    {isTwoFactorStep && (
                        <p className="text-sm text-muted-foreground">
                            {useRecoveryCode
                                ? "Enter one of your saved recovery codes."
                                : "Enter the 6-digit code from your authenticator app."}
                        </p>
                    )}
                </div>

                {error && (
                    <div className="mb-6 p-3 bg-destructive/15 border border-destructive/30 text-destructive text-sm rounded-md">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-5">
                    {isTwoFactorStep ? (
                        <div className="space-y-2">
                            <label htmlFor="two-factor-code" className="text-sm font-medium">
                                {useRecoveryCode ? "Recovery code" : "Authentication code"}
                            </label>
                            <Input
                                id="two-factor-code"
                                type="text"
                                inputMode={useRecoveryCode ? "text" : "numeric"}
                                autoComplete="one-time-code"
                                autoFocus
                                maxLength={64}
                                value={twoFactorCode}
                                onChange={(event) => setTwoFactorCode(event.target.value)}
                                required
                                placeholder={useRecoveryCode ? "Enter a recovery code" : "000000"}
                                className="bg-background text-center font-mono tracking-widest"
                            />
                            {attemptsRemaining !== null && attemptsRemaining > 0 && (
                                <p className="text-xs text-muted-foreground">
                                    {attemptsRemaining} attempt{attemptsRemaining === 1 ? "" : "s"} remaining.
                                </p>
                            )}
                            <Button
                                type="button"
                                variant="link"
                                className="h-auto p-0 text-sm text-muted-foreground"
                                onClick={() => {
                                    setUseRecoveryCode((current) => !current);
                                    setTwoFactorCode("");
                                    setError("");
                                }}
                            >
                                {useRecoveryCode ? "Use an authenticator code" : "Use a recovery code"}
                            </Button>
                        </div>
                    ) : (
                    <>
                    <div className="space-y-2">
                        <label
                            htmlFor="email"
                            className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                        >
                            Email
                        </label>
                        <Input
                            type="email"
                            id="email"
                            value={email}
                            onChange={(e) => {
                                setEmail(e.target.value);
                                setFailedLoginAttempts(0);
                            }}
                            required
                            placeholder="admin@example.com"
                            className="bg-background"
                        />
                    </div>

                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <label htmlFor="password" className="text-sm font-medium leading-none">
                                Password
                            </label>
                        </div>
                        <div className="flex justify-items-center">
                            <Input
                                type={showPassword ? "text" : "password"}
                                id="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                placeholder="••••••••"
                                className="bg-background "
                            />
                            <Button
                                type="button"
                                onClick={() => setShowPassword((prev) => !prev)}
                                style={{ marginLeft: "10px" }}
                            >
                                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </Button>
                        </div>
                        {failedLoginAttempts >= 3 && (
                            <p className="text-xs text-amber-700" role="alert" aria-live="polite">
                                Repeated failed sign-ins increase the lock duration. A fourth lockout permanently locks the account until an administrator unlocks it.
                            </p>
                        )}
                    </div>

                    <div className="flex items-center space-x-2">
                        <Checkbox id="remember" onCheckedChange={(checked: boolean) => handleIsRememberMe(checked)} />
                        <label htmlFor="remember" className="text-sm font-medium leading-none cursor-pointer">
                            Remember me
                        </label>
                    </div>
                    </>
                    )}

                    <Button type="submit" className="w-full" disabled={isLoading}>
                        {isLoading ? (
                            <span className="flex items-center gap-2">
                                <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                                    <circle
                                        className="opacity-25"
                                        cx="12"
                                        cy="12"
                                        r="10"
                                        stroke="currentColor"
                                        strokeWidth="4"
                                        fill="none"
                                    />
                                    <path
                                        className="opacity-75"
                                        fill="currentColor"
                                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                    />
                                </svg>
                                Processing...
                            </span>
                        ) : (
                            isTwoFactorStep ? "Verify and sign in" : "Login"
                        )}
                    </Button>
                    {isTwoFactorStep && (
                        <Button type="button" variant="outline" className="w-full" onClick={handleBackFromTwoFactor}>
                            Back to sign in
                        </Button>
                    )}
                </form>

                {!isTwoFactorStep && (
                    <Button disabled={isLoading} onClick={handleGoogleLogin} variant="outline" className="w-full mt-3">
                        <FcGoogle className="mr-2 h-4 w-4" /> Continue with Google
                    </Button>
                )}

                {!isTwoFactorStep && (
                    <div className="mt-4 text-center">
                        <p className="text-sm text-muted-foreground">
                            Don't have an account yet?{" "}
                            <Button
                                variant="link"
                                className="p-0 h-auto font-semibold text-primary"
                                onClick={() => navigate("/register")}
                            >
                                Register now
                            </Button>
                        </p>
                    </div>
                )}

                {!isTwoFactorStep && (
                    <div className="mt-8 pt-6 border-t border-dashed">
                        <p className="text-xs font-semibold uppercase text-muted-foreground mb-3">(Test Only):</p>
                        <div className="space-y-2 text-sm bg-muted/50 p-3 rounded-lg border">
                            <p className="flex justify-between">
                                <span className="text-muted-foreground font-mono text-[11px]">ADMIN:</span>
                                <span className="font-medium">admin@example.com / password123</span>
                            </p>
                            <p className="flex justify-between">
                                <span className="text-muted-foreground font-mono text-[11px]">STUDENT:</span>
                                <span className="font-medium">student@example.com / password123</span>
                            </p>
                            <p className="flex justify-between">
                                <span className="text-muted-foreground font-mono text-[11px]">TEACHER:</span>
                                <span className="font-medium">teacher@example.com / password123</span>
                            </p>
                        </div>
                    </div>
                )}
            </motion.div>
        </div>
    );
};
