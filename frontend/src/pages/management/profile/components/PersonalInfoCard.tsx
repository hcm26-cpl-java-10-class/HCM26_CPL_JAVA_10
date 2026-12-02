import React, { useState, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Check, X, Lock, AlertCircle, Loader2 } from "lucide-react";
import type { UserProfileData, ProfileFormValues, ProfileFormErrors } from "../types";

interface PersonalInfoCardProps {
  profile: UserProfileData;
  isEditing: boolean;
  disabled?: boolean;
  isSaving?: boolean;
  onStartEditing: () => void;
  onCancelEditing: () => void;
  onSaveProfile: (updatedValues: ProfileFormValues) => Promise<void>;
}

// --- Shared input style constants ---
const EDITABLE_INPUT_CLASSES =
  "bg-white dark:bg-zinc-950 border-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 dark:border-slate-600 dark:focus:border-slate-200 dark:focus:ring-slate-200/15 text-slate-900 dark:text-zinc-100 disabled:opacity-100";

const LOCKED_INPUT_CLASSES =
  "bg-slate-100/80 dark:bg-zinc-900/80 border-slate-200 dark:border-zinc-800 text-slate-800 dark:text-zinc-200 cursor-not-allowed disabled:opacity-100 read-only:opacity-100";

const VIEW_MODE_INPUT_CLASSES =
  "bg-slate-100/80 dark:bg-zinc-900/80 border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 disabled:text-slate-900 dark:disabled:text-zinc-100 disabled:opacity-100 read-only:opacity-100";

export const PersonalInfoCard: React.FC<PersonalInfoCardProps> = ({
  profile,
  isEditing,
  isSaving = false,
  onCancelEditing,
  onSaveProfile,
}) => {
  const [formValues, setFormValues] = useState<ProfileFormValues>({
    fullName: profile.fullName || "",
    email: profile.email || "",
    phoneNumber: profile.phoneNumber || "",
  });

  const [errors, setErrors] = useState<ProfileFormErrors>({});
  const [localSaving, setLocalSaving] = useState(false);
  const saving = isSaving || localSaving;

  // Sync with profile prop when it changes or when toggling edit mode
  useEffect(() => {
    setFormValues({
      fullName: profile.fullName || "",
      email: profile.email || "",
      phoneNumber: profile.phoneNumber || "",
    });
    setErrors({});
  }, [profile, isEditing]);

  const validate = (): boolean => {
    const newErrors: ProfileFormErrors = {};

    // Validate Full Name
    const trimmedName = formValues.fullName.trim();
    if (!trimmedName) {
      newErrors.fullName = "Full name is required.";
    } else if (trimmedName.length < 2) {
      newErrors.fullName = "Full name must be at least 2 characters.";
    } else if (trimmedName.length > 100) {
      newErrors.fullName = "Full name must not exceed 100 characters.";
    }

    // Validate Email
    const trimmedEmail = formValues.email.trim();
    if (!trimmedEmail) {
      newErrors.email = "Email is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      newErrors.email = "Please enter a valid email address.";
    }

    // Validate Phone Number
    const trimmedPhone = formValues.phoneNumber.trim();
    const cleanedPhone = trimmedPhone.replace(/[\s\-().]/g, "");
    if (!trimmedPhone) {
      newErrors.phoneNumber = "Phone number is required.";
    } else if (!/^\+?[0-9]{8,15}$/.test(cleanedPhone)) {
      newErrors.phoneNumber = "Please enter a valid phone number (8–15 digits, e.g. 0903 221 879).";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const isFormChanged =
    formValues.fullName.trim() !== (profile.fullName || "").trim() ||
    formValues.email.trim() !== (profile.email || "").trim() ||
    formValues.phoneNumber.trim() !== (profile.phoneNumber || "").trim();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    if (!isFormChanged) {
      onCancelEditing();
      return;
    }

    try {
      setLocalSaving(true);
      await onSaveProfile({
        fullName: formValues.fullName.trim(),
        email: formValues.email.trim(),
        phoneNumber: formValues.phoneNumber.trim(),
      });
    } finally {
      setLocalSaving(false);
    }
  };

  return (
    <Card className="gap-3 p-4 shadow-xs transition-all">
      <CardHeader className="gap-0.5 p-0">
        <CardTitle className="text-sm font-bold">Personal Information</CardTitle>
        <CardDescription className="text-xs">
          View and manage your personal contact details. Locked fields are managed by administrators.
        </CardDescription>
      </CardHeader>

      <CardContent className="p-0">
        <form id="profile-form" onSubmit={handleSave}>
          {/* 6 fields in a compact 3-column desktop grid (2 rows) */}
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
            {/* 1. Full Name (Editable) */}
            <div className="flex flex-col gap-1">
              <Label htmlFor="fullName" className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                Full Name {isEditing && <span className="text-red-500">*</span>}
              </Label>
              <Input
                id="fullName"
                name="fullName"
                type="text"
                disabled={!isEditing || saving}
                value={formValues.fullName}
                onChange={(e) => {
                  setFormValues((prev) => ({ ...prev, fullName: e.target.value }));
                  if (errors.fullName) {
                    setErrors((prev) => ({ ...prev, fullName: undefined }));
                  }
                }}
                className={`h-9 text-sm ${
                  isEditing
                    ? `${EDITABLE_INPUT_CLASSES} ${errors.fullName ? "border-red-500 focus:border-red-500 focus:ring-red-500/20" : ""}`
                    : VIEW_MODE_INPUT_CLASSES
                }`}
                placeholder="Enter full name"
              />
              {errors.fullName && (
                <p className="text-xs text-red-500 flex items-center gap-1 mt-0.5">
                  <AlertCircle className="size-3.5" />
                  {errors.fullName}
                </p>
              )}
            </div>

            {/* 2. Email (Read-only) */}
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <Label htmlFor="email" className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                  Email {isEditing && <span className="text-red-500">*</span>}
                </Label>
                <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <Lock className="size-3 text-gray-400" /> Read-only
                </span>
              </div>
              <Input
                id="email"
                name="email"
                type="email"
                disabled
                readOnly
                value={isEditing ? formValues.email : profile.email}
                onChange={(e) => {
                  setFormValues((prev) => ({ ...prev, email: e.target.value }));
                  if (errors.email) {
                    setErrors((prev) => ({ ...prev, email: undefined }));
                  }
                }}
                className={`h-9 text-sm ${LOCKED_INPUT_CLASSES}`}
                placeholder="Enter email address"
              />
              {errors.email && (
                <p className="text-xs text-red-500 flex items-center gap-1 mt-0.5">
                  <AlertCircle className="size-3.5" />
                  {errors.email}
                </p>
              )}
            </div>

            {/* 3. Employee Code (Read-only always) */}
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <Label htmlFor="employeeCode" className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                  {profile.role?.toUpperCase() === "STUDENT" ? "Student Code" : "Employee Code"}
                </Label>
                <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <Lock className="size-3 text-gray-400" /> Read-only
                </span>
              </div>
              <Input
                id="employeeCode"
                type="text"
                disabled
                value={profile.employeeCode}
                className={`h-9 text-sm ${LOCKED_INPUT_CLASSES}`}
                readOnly
              />
            </div>

            {/* 4. Phone Number (Editable) */}
            <div className="flex flex-col gap-1">
              <Label htmlFor="phoneNumber" className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                Phone Number {isEditing && <span className="text-red-500">*</span>}
              </Label>
              <Input
                id="phoneNumber"
                name="phoneNumber"
                type="tel"
                disabled={!isEditing || saving}
                value={!isEditing && !formValues.phoneNumber ? "Not provided" : formValues.phoneNumber}
                onChange={(e) => {
                  setFormValues((prev) => ({ ...prev, phoneNumber: e.target.value }));
                  if (errors.phoneNumber) {
                    setErrors((prev) => ({ ...prev, phoneNumber: undefined }));
                  }
                }}
                className={`h-9 text-sm ${
                  isEditing
                    ? `${EDITABLE_INPUT_CLASSES} ${errors.phoneNumber ? "border-red-500 focus:border-red-500 focus:ring-red-500/20" : ""}`
                    : `${VIEW_MODE_INPUT_CLASSES} ${!formValues.phoneNumber ? "text-muted-foreground italic" : ""}`
                }`}
                placeholder={isEditing ? "e.g. 0903 221 879" : "Not provided"}
              />
              {errors.phoneNumber && (
                <p className="text-xs text-red-500 flex items-center gap-1 mt-0.5">
                  <AlertCircle className="size-3.5" />
                  {errors.phoneNumber}
                </p>
              )}
            </div>

            {/* 5. Role (Read-only always) */}
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <Label htmlFor="role" className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                  Role
                </Label>
                <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <Lock className="size-3 text-gray-400" /> Managed by Admin
                </span>
              </div>
              <Input
                id="role"
                type="text"
                disabled
                value={profile.role}
                className={`h-9 text-sm ${LOCKED_INPUT_CLASSES}`}
                readOnly
              />
            </div>

            {/* 6. Department (Read-only always) */}
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <Label htmlFor="department" className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                  Department
                </Label>
                <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <Lock className="size-3 text-gray-400" /> Managed by Admin
                </span>
              </div>
              <Input
                id="department"
                type="text"
                disabled
                value={profile.department}
                className={`h-9 text-sm ${LOCKED_INPUT_CLASSES}`}
                readOnly
              />
            </div>
          </div>

          {/* Action buttons visible during Edit Mode */}
          {isEditing && (
            <div className="flex items-center justify-end gap-2.5 mt-4 pt-3 border-t border-border">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onCancelEditing}
                disabled={saving}
                className="h-8 cursor-pointer px-3 text-xs"
              >
                <X className="size-3.5 mr-1" />
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={saving}
                className="h-8 cursor-pointer px-3 text-xs font-medium disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <Loader2 className="size-3.5 mr-1.5 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Check className="size-3.5 mr-1" />
                    Save Changes
                  </>
                )}
              </Button>
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  );
};
