import { MainLayout } from "@/components/layout/MainLayout";
import { AuditSecurityPanel } from "@/components/audit/AuditSecurityPanel";

export default function SecurityCenterPage() {
    return (
        <MainLayout pathName={{ admin: "Administration", security: "Security" }}>
            <div className="min-h-full bg-muted/50 dark:bg-transparent px-4 py-4 md:px-6 lg:px-7">
                <div className="mx-auto max-w-none space-y-4">
                    <div>
                        <h1 className="text-xl font-semibold text-foreground">
                            Security
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Suspicious activity alerts and temporarily blocked users.
                        </p>
                    </div>
                    <AuditSecurityPanel />
                </div>
            </div>
        </MainLayout>
    );
}
