import { useState, type ComponentProps } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import axios from "axios";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { motion } from "motion/react";

import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { authApi } from "@/api/features/auth.api";
import { passwordChanged } from "@/store/slices/auth/authSlice";
import type { RootState } from "@/store/store";
import { getHomePathByRole, resolveEffectivePermissions } from "@/utils/rbac.utils";

// Same rules as the server (PasswordPolicy): 8-64 characters, a letter and a digit, no spaces.
const changePasswordSchema = z
    .object({
        currentPassword: z.string().min(1, "Enter your current password"),
        newPassword: z
            .string()
            .min(8, "Password must be at least 8 characters")
            .max(64, "Password must be at most 64 characters")
            .refine((value) => !/\s/.test(value), "Password must not contain spaces")
            .refine(
                (value) => /\p{L}/u.test(value) && /\d/.test(value),
                "Password must contain at least one letter and one number",
            ),
        confirmPassword: z.string().min(1, "Confirm your new password"),
    })
    .refine((data) => data.newPassword === data.confirmPassword, {
        message: "Passwords don't match",
        path: ["confirmPassword"],
    })
    .refine((data) => data.newPassword !== data.currentPassword, {
        message: "New password must be different from the current password",
        path: ["newPassword"],
    });

type ChangePasswordForm = z.infer<typeof changePasswordSchema>;

function PasswordInput({
    field,
    placeholder,
    autoComplete,
}: {
    field: ComponentProps<typeof Input>;
    placeholder: string;
    autoComplete: string;
}) {
    const [visible, setVisible] = useState(false);
    return (
        <div className="relative">
            <FormControl>
                <Input
                    {...field}
                    type={visible ? "text" : "password"}
                    placeholder={placeholder}
                    autoComplete={autoComplete}
                    className="h-11 pr-10"
                />
            </FormControl>
            <button
                type="button"
                onClick={() => setVisible((v) => !v)}
                className="absolute right-3 top-3 text-muted-foreground"
                aria-label={visible ? "Hide password" : "Show password"}
            >
                {visible ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
        </div>
    );
}

export default function ChangePasswordPage() {
    const navigate = useNavigate();
    const dispatch = useDispatch();
    const { isAuthenticated, mustChangePassword, role, rolePermissions, permissions } = useSelector(
        (state: RootState) => state.auth,
    );
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    const form = useForm<ChangePasswordForm>({
        resolver: zodResolver(changePasswordSchema),
        defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
    });

    if (!isAuthenticated) {
        return <Navigate to="/login" replace />;
    }

    const onSubmit = async (values: ChangePasswordForm) => {
        setError("");
        setLoading(true);
        try {
            await authApi.changePassword({
                currentPassword: values.currentPassword,
                newPassword: values.newPassword,
            });
            dispatch(passwordChanged());
            toast.success("Password changed");
            navigate(getHomePathByRole(role, resolveEffectivePermissions(role, rolePermissions, permissions)), {
                replace: true,
            });
        } catch (err) {
            if (axios.isAxiosError(err)) {
                setError(err.response?.data?.message || "Could not change the password. Please try again.");
            } else {
                setError("An unexpected error occurred!");
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-background p-4">
            <motion.div
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, ease: "easeOut" }}
                className="max-w-md w-full border rounded-xl shadow-lg p-8 bg-card text-card-foreground"
            >
                <div className="space-y-2 text-center mb-6">
                    <h2 className="text-2xl font-bold tracking-tight">Change your password</h2>
                    {mustChangePassword && (
                        <p className="text-sm text-muted-foreground">
                            You are using a password that was generated for you. Choose your own password to continue.
                        </p>
                    )}
                </div>

                {error && (
                    <div className="mb-5 p-3 bg-destructive/15 border border-destructive/30 text-destructive text-sm rounded-md">
                        {error}
                    </div>
                )}

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                        <FormField
                            control={form.control}
                            name="currentPassword"
                            render={({ field }) => (
                                <FormItem>
                                    <PasswordInput
                                        field={field}
                                        placeholder="Current password"
                                        autoComplete="current-password"
                                    />
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="newPassword"
                            render={({ field }) => (
                                <FormItem>
                                    <PasswordInput field={field} placeholder="New password" autoComplete="new-password" />
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="confirmPassword"
                            render={({ field }) => (
                                <FormItem>
                                    <PasswordInput
                                        field={field}
                                        placeholder="Confirm new password"
                                        autoComplete="new-password"
                                    />
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <p className="text-xs text-muted-foreground">
                            8-64 characters, with at least one letter and one number, and no spaces.
                        </p>

                        <Button type="submit" className="w-full h-11" disabled={loading}>
                            {loading ? <Loader2 className="animate-spin" size={18} /> : "Change password"}
                        </Button>
                    </form>
                </Form>

                <div className="mt-4 text-center">
                    <button
                        type="button"
                        onClick={() => navigate("/logout")}
                        className="text-sm text-muted-foreground hover:underline"
                    >
                        Sign out
                    </button>
                </div>
            </motion.div>
        </div>
    );
}
