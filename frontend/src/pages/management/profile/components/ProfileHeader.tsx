import React from "react";
import { Link } from "react-router-dom";
import { Shield, User } from "lucide-react";

export const ProfileHeader: React.FC = () => {
  return (
    <div className="flex flex-col gap-2 border-b border-border pb-2.5 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          Personal Profile
        </h1>
        <p className="text-xs text-muted-foreground">
          Manage your personal information and review account status.
        </p>
      </div>

      {/* Sub-navigation Tabs */}
      <nav aria-label="Account sections" className="flex items-center gap-1">
        <Link
          to="/account"
          className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-slate-100 dark:text-slate-900"
        >
          <User className="size-3.5" />
          Profile
        </Link>
        <Link
          to="/account/security"
          className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Shield className="size-3.5" />
          Security
        </Link>
      </nav>
    </div>
  );
};
