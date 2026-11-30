import React from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { UserCheck, X, Check, Loader2, Shield, User } from "lucide-react";

interface ProfileHeaderProps {
  isEditing: boolean;
  disabled?: boolean;
  isSaving?: boolean;
  onTriggerUpdateProfile: () => void;
  onCancelEditing: () => void;
}

export const ProfileHeader: React.FC<ProfileHeaderProps> = ({
  isEditing,
  disabled = false,
  isSaving = false,
  onTriggerUpdateProfile,
  onCancelEditing,
}) => {
  return (
    <div className="flex flex-col gap-4 pb-6">
      {/* Title & Actions Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            Personal Profile
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Manage your personal information.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {!isEditing ? (
            <>
              <Button
                type="button"
                disabled={disabled}
                onClick={onTriggerUpdateProfile}
                className="bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs transition-colors cursor-pointer"
              >
                <UserCheck className="h-4 w-4 mr-1" />
                Edit Profile
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={onCancelEditing}
                disabled={isSaving}
                className="cursor-pointer"
              >
                <X className="h-4 w-4 mr-1" />
                Cancel
              </Button>

              <Button
                type="submit"
                form="profile-form"
                disabled={isSaving}
                className="bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs transition-colors cursor-pointer"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4 mr-1" />
                    Save Changes
                  </>
                )}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-gray-200 dark:border-border">
        <Link
          to="/account"
          className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 border-blue-600 text-blue-600 dark:text-blue-400"
        >
          <User className="h-4 w-4" />
          Profile
        </Link>
        <Link
          to="/account/security"
          className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 border-transparent text-muted-foreground hover:text-foreground transition-colors"
        >
          <Shield className="h-4 w-4" />
          Security
        </Link>
      </div>
    </div>
  );
};
