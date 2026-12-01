import { authApi, type TwoFactorSetupResponse } from "@/api/features/auth.api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { Copy, Download, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

type CredentialAction = "disable" | "regenerate";

const getApiError = (error: unknown, fallback: string): string => {
    if (axios.isAxiosError(error)) {
        const message = error.response?.data?.message;
        if (typeof message === "string" && message.trim()) return message;
    }
    if (error instanceof Error && error.message) return error.message;
    return fallback;
};

export function TwoFactorSettingsCard() {
    const queryClient = useQueryClient();
    const [setupOpen, setSetupOpen] = useState(false);
    const [setupData, setSetupData] = useState<TwoFactorSetupResponse | null>(null);
    const [setupCode, setSetupCode] = useState("");
    const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
    const [recoveryOpen, setRecoveryOpen] = useState(false);
    const [recoveryCodesSaved, setRecoveryCodesSaved] = useState(false);
    const [credentialAction, setCredentialAction] = useState<CredentialAction | null>(null);
    const [credentialOpen, setCredentialOpen] = useState(false);
    const [password, setPassword] = useState("");
    const [code, setCode] = useState("");
    const [error, setError] = useState("");

    const statusQuery = useQuery({
        queryKey: ["two-factor-status"],
        queryFn: () => authApi.getTwoFactorStatus(),
    });

    const setupMutation = useMutation({
        mutationFn: () => authApi.setupTwoFactor(),
        onSuccess: (data) => {
            setSetupData(data);
            setSetupCode("");
            setError("");
            setSetupOpen(true);
        },
        onError: (cause) => toast.error(getApiError(cause, "Could not start two-factor setup")),
    });

    const enableMutation = useMutation({
        mutationFn: () => authApi.enableTwoFactor(setupCode.trim()),
        onSuccess: (result) => {
            setSetupOpen(false);
            setSetupData(null);
            setSetupCode("");
            setRecoveryCodes(result.recoveryCodes);
            setRecoveryCodesSaved(false);
            setRecoveryOpen(true);
            void queryClient.invalidateQueries({ queryKey: ["two-factor-status"] });
            toast.success("Two-factor authentication enabled");
            if (!result.notificationSent) {
                toast.warning("The security notification email could not be sent");
            }
        },
        onError: (cause) => setError(getApiError(cause, "Could not enable two-factor authentication")),
    });

    const disableMutation = useMutation({
        mutationFn: () => authApi.disableTwoFactor(password, code.trim()),
        onSuccess: () => {
            setCredentialOpen(false);
            setPassword("");
            setCode("");
            setCredentialAction(null);
            setError("");
            void queryClient.invalidateQueries({ queryKey: ["two-factor-status"] });
            toast.success("Two-factor authentication disabled");
        },
        onError: (cause) => setError(getApiError(cause, "Could not disable two-factor authentication")),
    });

    const regenerateMutation = useMutation({
        mutationFn: () => authApi.regenerateTwoFactorRecoveryCodes(password, code.trim()),
        onSuccess: (codes) => {
            setCredentialOpen(false);
            setPassword("");
            setCode("");
            setCredentialAction(null);
            setError("");
            setRecoveryCodes(codes);
            setRecoveryCodesSaved(false);
            setRecoveryOpen(true);
        },
        onError: (cause) => setError(getApiError(cause, "Could not regenerate recovery codes")),
    });

    const isCredentialPending = disableMutation.isPending || regenerateMutation.isPending;

    const openCredentialDialog = (action: CredentialAction) => {
        setCredentialAction(action);
        setPassword("");
        setCode("");
        setError("");
        setCredentialOpen(true);
    };

    const submitCredentialAction = (event: FormEvent) => {
        event.preventDefault();
        setError("");
        if (credentialAction === "disable") {
            disableMutation.mutate();
        } else if (credentialAction === "regenerate") {
            regenerateMutation.mutate();
        }
    };

    const copyRecoveryCodes = async () => {
        try {
            await navigator.clipboard.writeText(recoveryCodes.join("\n"));
            toast.success("Recovery codes copied");
        } catch {
            toast.error("Could not copy recovery codes");
        }
    };

    const downloadRecoveryCodes = () => {
        const file = new Blob([`${recoveryCodes.join("\n")}\n`], { type: "text/plain;charset=utf-8" });
        const url = URL.createObjectURL(file);
        const link = document.createElement("a");
        link.href = url;
        link.download = "two-factor-recovery-codes.txt";
        link.click();
        URL.revokeObjectURL(url);
    };

    return (
        <>
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-lg">
                        <ShieldCheck className="size-5" />
                        Two-factor authentication
                    </CardTitle>
                    <CardDescription>
                        Require an authenticator code or a recovery code after your password at sign-in.
                    </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-2">
                        {statusQuery.isPending ? (
                            <p className="text-sm text-muted-foreground">Loading 2FA status…</p>
                        ) : statusQuery.isError ? (
                            <p className="text-sm text-muted-foreground">
                                Could not load 2FA status. Refresh the page to try again.
                            </p>
                        ) : (
                            <>
                                <Badge
                                    className={
                                        statusQuery.data.enabled
                                            ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                                            : "border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-300"
                                    }
                                    variant={statusQuery.data.enabled ? "default" : "outline"}
                                >
                                    {statusQuery.data.enabled ? "Enabled" : "Not enabled"}
                                </Badge>
                                <p className="text-sm text-muted-foreground">
                                    {statusQuery.data.enabled
                                        ? "Your account uses a second sign-in step."
                                        : "Set up an authenticator app to add a second sign-in step."}
                                </p>
                            </>
                        )}
                    </div>
                    {!statusQuery.isError && (
                        <div className="flex flex-wrap gap-2">
                            {statusQuery.data?.enabled ? (
                                <>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        disabled={isCredentialPending}
                                        onClick={() => openCredentialDialog("regenerate")}
                                    >
                                        Regenerate recovery codes
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        disabled={isCredentialPending}
                                        onClick={() => openCredentialDialog("disable")}
                                    >
                                        Disable 2FA
                                    </Button>
                                </>
                            ) : (
                                <Button
                                    type="button"
                                    disabled={statusQuery.isPending || setupMutation.isPending}
                                    onClick={() => setupMutation.mutate()}
                                >
                                    {setupMutation.isPending ? "Preparing…" : "Enable 2FA"}
                                </Button>
                            )}
                        </div>
                    )}
                </CardContent>
            </Card>

            <Dialog
                open={setupOpen}
                onOpenChange={(open) => {
                    setSetupOpen(open);
                    if (!open) {
                        setSetupData(null);
                        setSetupCode("");
                        setError("");
                    }
                }}
            >
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Set up an authenticator</DialogTitle>
                        <DialogDescription>
                            Scan this QR code, then enter the current six-digit code from your authenticator app.
                        </DialogDescription>
                    </DialogHeader>
                    {setupData && (
                        <div className="space-y-4">
                            <img
                                src={setupData.qrCodeDataUri}
                                alt="Two-factor authenticator QR code"
                                className="mx-auto size-48 rounded border bg-white p-2"
                            />
                            <div className="rounded-md border bg-muted/40 p-3 text-center">
                                <p className="mb-1 text-xs text-muted-foreground">Manual setup key</p>
                                <code className="break-all font-mono text-sm">{setupData.manualEntryKey}</code>
                            </div>
                            {error && <p className="text-sm text-destructive">{error}</p>}
                            <form
                                className="space-y-3"
                                onSubmit={(event) => {
                                    event.preventDefault();
                                    setError("");
                                    enableMutation.mutate();
                                }}
                            >
                                <label htmlFor="two-factor-setup-code" className="text-sm font-medium">
                                    Authentication code
                                </label>
                                <Input
                                    id="two-factor-setup-code"
                                    value={setupCode}
                                    onChange={(event) => setSetupCode(event.target.value)}
                                    inputMode="numeric"
                                    autoComplete="one-time-code"
                                    maxLength={6}
                                    required
                                    placeholder="000000"
                                />
                                <Button
                                    type="submit"
                                    className="w-full"
                                    disabled={enableMutation.isPending || !/^\d{6}$/.test(setupCode.trim())}
                                >
                                    {enableMutation.isPending ? "Verifying…" : "Verify and enable"}
                                </Button>
                            </form>
                        </div>
                    )}
                </DialogContent>
            </Dialog>

            <Dialog
                open={credentialOpen}
                onOpenChange={(open) => {
                    setCredentialOpen(open);
                    if (!open) {
                        setPassword("");
                        setCode("");
                        setCredentialAction(null);
                        setError("");
                    }
                }}
            >
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {credentialAction === "disable" ? "Disable two-factor authentication" : "Regenerate recovery codes"}
                        </DialogTitle>
                        <DialogDescription>
                            Confirm with your current password and an authenticator or unused recovery code.
                        </DialogDescription>
                    </DialogHeader>
                    <form className="space-y-4" onSubmit={submitCredentialAction}>
                        <div className="space-y-2">
                            <label htmlFor="two-factor-current-password" className="text-sm font-medium">
                                Current password
                            </label>
                            <Input
                                id="two-factor-current-password"
                                type="password"
                                autoComplete="current-password"
                                value={password}
                                onChange={(event) => setPassword(event.target.value)}
                                required
                            />
                        </div>
                        <div className="space-y-2">
                            <label htmlFor="two-factor-confirmation-code" className="text-sm font-medium">
                                Authenticator or recovery code
                            </label>
                            <Input
                                id="two-factor-confirmation-code"
                                value={code}
                                onChange={(event) => setCode(event.target.value)}
                                autoComplete="one-time-code"
                                maxLength={64}
                                required
                            />
                        </div>
                        {error && <p className="text-sm text-destructive">{error}</p>}
                        <Button type="submit" className="w-full" disabled={isCredentialPending}>
                            {isCredentialPending ? "Processing…" : "Confirm"}
                        </Button>
                    </form>
                </DialogContent>
            </Dialog>

            <Dialog
                open={recoveryOpen}
                onOpenChange={(open) => {
                    if (!open && !recoveryCodesSaved) return;
                    setRecoveryOpen(open);
                    if (!open) setRecoveryCodes([]);
                }}
            >
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Save your recovery codes</DialogTitle>
                        <DialogDescription>
                            Each code can be used once if you lose access to your authenticator. Store these codes securely.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid grid-cols-2 gap-2 rounded-md border bg-muted/40 p-3 font-mono text-sm">
                        {recoveryCodes.map((recoveryCode) => (
                            <span key={recoveryCode}>{recoveryCode}</span>
                        ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button type="button" variant="outline" onClick={() => void copyRecoveryCodes()}>
                            <Copy className="mr-2 size-4" />
                            Copy
                        </Button>
                        <Button type="button" variant="outline" onClick={downloadRecoveryCodes}>
                            <Download className="mr-2 size-4" />
                            Download
                        </Button>
                    </div>
                    <div className="flex items-center gap-2">
                        <Checkbox
                            id="recovery-codes-saved"
                            checked={recoveryCodesSaved}
                            onCheckedChange={(checked) => setRecoveryCodesSaved(checked === true)}
                        />
                        <label htmlFor="recovery-codes-saved" className="cursor-pointer text-sm">
                            I have saved these recovery codes
                        </label>
                    </div>
                    <Button type="button" disabled={!recoveryCodesSaved} onClick={() => setRecoveryOpen(false)}>
                        Done
                    </Button>
                </DialogContent>
            </Dialog>
        </>
    );
}
