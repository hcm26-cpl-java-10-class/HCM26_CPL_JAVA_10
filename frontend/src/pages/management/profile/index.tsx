

import React, { useState, useMemo, useEffect } from "react";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "sonner";
import { MainLayout } from "@/components/layout/MainLayout";
import { store } from "@/store/store";
import type { RootState } from "@/store/store";
import { initialProfileData } from "./mockData";
import { ProfileHeader } from "./components/ProfileHeader";
import { ProfileSummaryCard } from "./components/ProfileSummaryCard";
import { PersonalInfoCard } from "./components/PersonalInfoCard";
import { RecentAccountActivityCard } from "./components/RecentAccountActivityCard";
import { AccountOverviewCard } from "./components/AccountOverviewCard";
import { AccountSecurityCard } from "./components/AccountSecurityCard";

import type { UserProfileData, ProfileFormValues } from "./types";
import type { UserSessionDTO } from "@/types/features/auth";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertTriangle, ShieldX, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { profileApi } from "@/api/features/profile.api";
import { authApi } from "@/api/features/auth.api";
import { updateUserProfile } from "@/store/slices/auth/authSlice";

export const PersonalProfilePage: React.FC = () => {

  const dispatch = useDispatch();
  const auth = useSelector((state: RootState) => state.auth);

  // Compute initials helper
  const computeInitials = (name: string): string => {
    if (!name) return "TA";
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  };

  // Combine auth user data with realistic defaults
  const initialData: UserProfileData = useMemo(() => {
    const authFullName =
      auth.firstName && auth.lastName
        ? `${auth.firstName} ${auth.lastName}`
        : auth.firstName || "";

    const fullName = authFullName.trim() || initialProfileData.fullName;
    const email = auth.email || initialProfileData.email;
    const role = auth.role || initialProfileData.role;

    return {
      ...initialProfileData,
      fullName,
      email,
      role: role.toUpperCase(),
      initials: computeInitials(fullName),
    };
  }, [auth.firstName, auth.lastName, auth.email, auth.role]);

  // Profile data state
  const [profile, setProfile] = useState<UserProfileData>(initialData);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [profileError, setProfileError] = useState(false);
  const [reload, setReload] = useState(0);

  // Real security overview & active session activity state
  const [twoFactorEnabled, setTwoFactorEnabled] = useState<boolean | null>(null);
  const [twoFactorLoading, setTwoFactorLoading] = useState<boolean>(false);
  const [sessions, setSessions] = useState<UserSessionDTO[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState<boolean>(false);
  const [sessionsError, setSessionsError] = useState<boolean>(false);

  const displayedProfile = profile.email ? profile : initialData;

  // Optional preview states for edge-case verification requested by SRS note
  // (normal, loading, empty, permission_denied, conflict)
  const [demoState, setDemoState] = useState<"normal" | "loading" | "empty" | "permission_denied" | "conflict">("normal");

  // Fetch real profile from backend when authenticated
  useEffect(() => {
    let cancelled = false;
    const fetchProfile = async () => {
      if (!auth.isAuthenticated && !localStorage.getItem("token")) {
        setIsLoading(false);
        return;
      }
      try {
        setIsLoading(true);
        setProfileError(false);
        const data = await profileApi.getProfile();
        if (cancelled) return;
        if (auth.email && data.email.trim().toLowerCase() !== auth.email.trim().toLowerCase()) {
          throw new Error("Profile identity does not match the session");
        }
        setProfile(data);
        // Synchronize Redux user name with backend profile
        dispatch(
          updateUserProfile({
            fullName: data.fullName,
            firstName: data.firstName,
            lastName: data.lastName,
          })
        );
      } catch (err: unknown) {
        if (!cancelled) setProfileError(true);
        // Fallback to initial local profile if backend is not reachable or unauthenticated
        const msg = err instanceof Error ? err.message : String(err);
        console.warn("Could not fetch profile from backend, using current session profile:", msg);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    setProfile(initialData);
    setIsEditing(false);
    fetchProfile();
    return () => { cancelled = true; };
  }, [auth.isAuthenticated, auth.email, dispatch, reload]);

  // Fetch real security overview (2FA status & active sessions) when authenticated
  useEffect(() => {
    let cancelled = false;
    const fetchSecurityOverview = async () => {
      if (!auth.isAuthenticated && !localStorage.getItem("token")) {
        setTwoFactorEnabled(null);
        setSessions([]);
        return;
      }

      setTwoFactorLoading(true);
      setSessionsLoading(true);
      setSessionsError(false);

      const [twoFactorRes, sessionsRes] = await Promise.allSettled([
        authApi.getTwoFactorStatus(),
        authApi.listSessions(),
      ]);

      if (cancelled) return;

      if (twoFactorRes.status === "fulfilled") {
        setTwoFactorEnabled(twoFactorRes.value.enabled);
      } else {
        setTwoFactorEnabled(null);
      }
      setTwoFactorLoading(false);

      if (sessionsRes.status === "fulfilled") {
        setSessions(sessionsRes.value ?? []);
      } else {
        setSessions([]);
        setSessionsError(true);
      }
      setSessionsLoading(false);
    };

    void fetchSecurityOverview();
    return () => { cancelled = true; };
  }, [auth.isAuthenticated, auth.email, reload]);

  // Save profile handler
  const handleSaveProfile = async (values: ProfileFormValues) => {
    if (demoState === "conflict") {
      toast.error("Update Conflict Detected", {
        description: "Your profile was modified from another session. Please reload to view latest changes.",
      });
      return;
    }

    try {
      setIsSaving(true);
      if (auth.isAuthenticated || localStorage.getItem("token")) {
        const updated = await profileApi.updateProfile({
          fullName: values.fullName.trim(),
          email: values.email.trim(),
          phoneNumber: values.phoneNumber.trim(),
        });
        if (store.getState().auth.email && auth.email && store.getState().auth.email.toLowerCase() !== auth.email.toLowerCase()) return;
        if (auth.email && updated.email.trim().toLowerCase() !== auth.email.trim().toLowerCase()) {
          throw new Error("Profile identity does not match the session");
        }
        setProfile(updated);
        // Synchronize Redux user and header with updated name
        dispatch(
          updateUserProfile({
            fullName: updated.fullName,
            firstName: updated.firstName,
            lastName: updated.lastName,
          })
        );
      } else {
        throw new Error("Please sign in before updating your profile.");
      }

      setIsEditing(false);
      toast.success("Profile updated successfully!", {
        description: "Your personal information has been saved.",
      });
    } catch (err: unknown) {
      const errData = axios.isAxiosError(err) ? err.response?.data : undefined;
      const serverMsg =
        errData?.message ||
        (errData?.errors
          ? Object.values(errData.errors).flat().join(", ")
          : null) ||
        "Failed to update profile. Please try again.";

      toast.error("Profile update failed", { description: serverMsg });
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <MainLayout
      compactHeader
      pathName={{
        "/fams/ho-so-ca-nhan-oi-mat-khau": "Personal Profile",
        "/fams/ho-so-ca-nhan-doi-mat-khau": "Personal Profile",
        "/fams/profile": "Personal Profile",
        "/profile": "Personal Profile",
        fams: "FAMS & LMS",
        identity: "Identity",
      }}
    >
      <div className="flex-1 w-full sm:w-[92%] lg:w-[88%] max-w-[1440px] mx-auto space-y-4">
        {/* Compact Header with Title & Profile/Security Tabs */}
        <ProfileHeader />

        {profileError && <Alert variant="destructive">
          <AlertTitle>Profile could not be loaded</AlertTitle>
          <AlertDescription>Your session information is shown. Retry before editing your profile.
            <Button variant="outline" size="sm" onClick={() => setReload(value => value + 1)}>Retry</Button>
          </AlertDescription>
        </Alert>}
        {/* Permission Denied Demo State */}
        {demoState === "permission_denied" && (
          <Alert variant="destructive" className="bg-red-50 border-red-200 text-red-900 dark:bg-red-950/40 dark:border-red-900">
            <ShieldX className="size-5 text-red-600" />
            <AlertTitle className="font-bold">Access Restricted</AlertTitle>
            <AlertDescription className="text-sm">
              You do not have permission to view or manage personal profile settings in this session.
            </AlertDescription>
          </Alert>
        )}

        {/* Concurrency Conflict Notice */}
        {demoState === "conflict" && (
          <Alert className="bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/40 dark:border-amber-900">
            <AlertTriangle className="size-5 text-amber-600" />
            <AlertTitle className="font-bold">Simulated Concurrency Conflict</AlertTitle>
            <AlertDescription className="text-sm flex items-center justify-between">
              <span>A concurrent update conflict will be triggered when submitting profile changes.</span>
              <Button
                size="xs"
                variant="outline"
                onClick={() => setDemoState("normal")}
                className="ml-4 cursor-pointer text-xs"
              >
                Reset State
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {/* Loading State Skeleton */}
        {isLoading || demoState === "loading" ? (
          <div className="space-y-4 animate-pulse">
            <div className="h-[76px] bg-muted rounded-xl" />
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,13fr)_minmax(0,7fr)] gap-4 items-stretch">
              <div className="space-y-4">
                <div className="h-52 bg-muted rounded-xl" />
                <div className="h-36 bg-muted rounded-xl" />
              </div>
              <div className="space-y-4">
                <div className="h-44 bg-muted rounded-xl" />
                <div className="h-44 bg-muted rounded-xl" />
              </div>
            </div>
          </div>
        ) : demoState === "empty" ? (
          <div className="bg-card rounded-xl border border-dashed border-border p-10 text-center space-y-3">
            <p className="text-muted-foreground text-sm">No profile data could be retrieved for this account.</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDemoState("normal")}
              className="cursor-pointer"
            >
              <RefreshCw className="size-3.5 mr-1.5" />
              Reload Profile
            </Button>
          </div>
        ) : demoState !== "permission_denied" ? (
          <div className="space-y-4">
            {/* Compact Full-Width User Profile Summary with Inline Edit Action */}
            <ProfileSummaryCard
              profile={displayedProfile}
              isEditing={isEditing}
              disabled={isLoading || profileError}
              isSaving={isSaving}
              onTriggerUpdateProfile={() => { if (!profileError && !isLoading) setIsEditing(true); }}
              onCancelEditing={() => setIsEditing(false)}
            />

            {/* High-Density Responsive Two-Column Layout (~65% Left / ~35% Right) */}
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,13fr)_minmax(0,7fr)] gap-4 items-stretch">
              <div className="min-w-0 flex flex-col gap-4">
                <PersonalInfoCard
                  key={auth.email}
                  disabled={isLoading || profileError}
                  isSaving={isSaving}
                  profile={displayedProfile}
                  isEditing={isEditing}
                  onStartEditing={() => { if (!profileError && !isLoading) setIsEditing(true); }}
                  onCancelEditing={() => setIsEditing(false)}
                  onSaveProfile={handleSaveProfile}
                />
                <RecentAccountActivityCard
                  profile={displayedProfile}
                  sessions={sessions}
                  sessionsLoading={sessionsLoading}
                  sessionsError={sessionsError}
                  className="flex-1"
                />
              </div>

              <div className="min-w-0 flex flex-col gap-4">
                <AccountOverviewCard profile={displayedProfile} />
                <AccountSecurityCard
                  twoFactorEnabled={twoFactorEnabled}
                  twoFactorLoading={twoFactorLoading}
                  activeSessionsCount={sessions.length}
                  sessionsLoading={sessionsLoading}
                  sessionsError={sessionsError}
                  className="flex-1"
                />
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </MainLayout>
  );
};

export default PersonalProfilePage;
