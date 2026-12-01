import { formatNumberNow } from "@/i18n/format";
import type { ForecastOverviewResponse } from "@/types";
import { AlertTriangle, Award, Gauge, Users } from "lucide-react";

interface ForecastOverviewCardsProps {
  overview?: ForecastOverviewResponse;
  isLoading: boolean;
}

export default function ForecastOverviewCards({
  overview,
  isLoading,
}: ForecastOverviewCardsProps) {
  if (isLoading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="h-30 animate-pulse rounded-xl border bg-muted/60"
          />
        ))}
      </div>
    );
  }

  const active = overview?.activeEnrollments ?? 0;
  const hasSufficientData = Boolean(overview?.sufficientData && active > 0);

  const cards = [
    {
      label: "Expected Certificates",
      value: hasSufficientData
        ? formatNumberNow(overview!.expectedCertificates)
        : "—",
      subtext: hasSufficientData
        ? `Projected in next ${overview!.horizonDays} days (weighted est. ${overview!.expectedCertificatesWeighted.toFixed(1)})`
        : "Insufficient learning data to project issuances",
      icon: Award,
    },
    {
      label: "At-Risk Learners",
      value: active > 0 ? formatNumberNow(overview!.atRiskLearners) : "—",
      subtext:
        active > 0
          ? `${overview!.highRiskLearners} high risk · ${overview!.mediumRiskLearners} medium risk`
          : "No active uncertified enrollments in scope",
      icon: AlertTriangle,
    },
    {
      label: "Completion Probability",
      value:
        overview?.averageCompletionProbability !== null &&
        overview?.averageCompletionProbability !== undefined
          ? `${overview.averageCompletionProbability.toFixed(1)}%`
          : "—",
      subtext:
        overview?.averageCertificateProbability !== null &&
        overview?.averageCertificateProbability !== undefined
          ? `Avg. certificate probability: ${overview.averageCertificateProbability.toFixed(1)}%`
          : "Awaiting active learner progress signals",
      icon: Gauge,
    },
    {
      label: "Active Enrollments",
      value: formatNumberNow(active),
      subtext:
        active > 0
          ? `${overview!.lowRiskLearners} on track (low risk) · excludes already certified`
          : "All learners certified or no active enrollments",
      icon: Users,
    },
  ];

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border bg-card p-4 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {card.label}
                </p>
                <span className="flex size-8 items-center justify-center rounded-lg border bg-muted/50 text-foreground">
                  <Icon className="size-4" />
                </span>
              </div>

              <p className="mt-3 text-2xl font-bold tracking-tight tabular-nums text-foreground">
                {card.value}
              </p>

              <p className="mt-1.5 text-xs leading-4 text-muted-foreground">
                {card.subtext}
              </p>
            </div>
          );
        })}
      </div>

      {overview && !hasSufficientData && (
        <div className="rounded-lg border border-dashed bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
          Insufficient active learning data is available in the selected scope
          to compute full projections. Metrics reflect real database records
          without synthetic placeholder figures.
        </div>
      )}
    </div>
  );
}
