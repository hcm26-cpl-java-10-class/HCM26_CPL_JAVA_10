import { useState } from "react";
import { Award, BarChart3, TrendingUp } from "lucide-react";
import { MainLayout } from "@/components/layout/MainLayout";
import IssuedCertificatesTab from "./IssuedCertificatesTab";
import CertificateForecastTab from "./forecast/CertificateForecastTab";
import CertificateInsights from "./insights/CertificateInsights";

type CertificateTab = "certificates" | "forecast" | "insights";

export default function CertificateManagement() {
  const [activeTab, setActiveTab] = useState<CertificateTab>("certificates");

  return (
    <MainLayout pathName={{ certificates: "Certificates" }}>
      <div className="mx-auto flex min-h-[calc(100vh-64px)] w-full max-w-7xl flex-col space-y-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Certificate Management
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage issued certificates, forecast upcoming completions with early
            warning, and review organizational certification coverage.
          </p>
        </div>

        <div role="tablist" aria-label="Certificate management sections" className="flex flex-wrap gap-2 border-b">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "certificates"}
            onClick={() => setActiveTab("certificates")}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
              activeTab === "certificates"
                ? "border-slate-900 text-foreground dark:border-slate-100"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Award size={16} />
            Certificates
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "forecast"}
            onClick={() => setActiveTab("forecast")}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
              activeTab === "forecast"
                ? "border-slate-900 text-foreground dark:border-slate-100"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <TrendingUp size={16} />
            Certificate Forecast
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "insights"}
            onClick={() => setActiveTab("insights")}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
              activeTab === "insights"
                ? "border-slate-900 text-foreground dark:border-slate-100"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <BarChart3 size={16} />
            Certificate Insights
          </button>
        </div>

        {activeTab === "certificates" && <IssuedCertificatesTab />}
        {activeTab === "forecast" && <CertificateForecastTab />}
        {activeTab === "insights" && <CertificateInsights />}
      </div>
    </MainLayout>
  );
}
