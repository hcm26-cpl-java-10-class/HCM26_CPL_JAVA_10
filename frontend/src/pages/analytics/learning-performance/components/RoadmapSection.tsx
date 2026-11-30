import React from "react";
import { Link } from "react-router-dom";
import { ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { Check, Info, Map as MapIcon, ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { LearningPerformanceData } from "../types";

interface RoadmapSectionProps {
  roadmap: LearningPerformanceData["roadmap"];
}

export const RoadmapSection: React.FC<RoadmapSectionProps> = ({ roadmap }) => {
  if (!roadmap) {
    return (
      <section
        aria-label="Learning Roadmap Performance"
        className="bg-white dark:bg-card rounded-xl border border-gray-200 dark:border-border p-8 shadow-xs text-center flex flex-col items-center justify-center gap-3"
      >
        <div className="size-12 rounded-full bg-gray-100 dark:bg-zinc-800 flex items-center justify-center text-gray-500">
          <MapIcon className="size-6" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
            No active Learning Roadmap found
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Create a personalized career roadmap to track your phase milestones.
          </p>
        </div>
        <Button asChild className="mt-1 bg-blue-600 hover:bg-blue-700 text-white">
          <Link to="/my-learning">
            Create Learning Roadmap
            <ArrowRight className="size-4 ml-1.5" />
          </Link>
        </Button>
      </section>
    );
  }

  const remainingPct = Math.max(0, 100 - roadmap.phaseCompletionPercentage);
  const donutData = [
    { name: "Completed", value: roadmap.phaseCompletionPercentage, color: "#10b981" },
    { name: "Remaining", value: remainingPct, color: "#e5e7eb" },
  ];

  return (
    <section
      aria-label="Learning Roadmap Performance"
      className="bg-white dark:bg-card rounded-xl border border-gray-200 dark:border-border shadow-xs overflow-hidden"
    >
      {/* Card Header */}
      <div className="p-5 border-b border-gray-100 dark:border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Learning Roadmap Performance
          </p>
          <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100 mt-0.5">
            {roadmap.careerGoal}
          </h2>
        </div>
        <Badge
          variant="secondary"
          className="bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/60 font-medium px-3 py-1 text-xs self-start sm:self-auto"
        >
          Version {roadmap.version} • Generated {roadmap.generatedDate}
        </Badge>
      </div>

      {/* Content 3 : 9 */}
      <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left Column (3/12): Roadmap Completion Donut */}
        <div className="lg:col-span-3 flex flex-col items-center justify-center text-center">
          <div className="relative size-36">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={donutData}
                  dataKey="value"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={64}
                  startAngle={90}
                  endAngle={-270}
                  stroke="none"
                >
                  {donutData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                {roadmap.phaseCompletionPercentage}%
              </span>
            </div>
          </div>
          <p className="text-xs font-medium text-gray-600 dark:text-gray-300 mt-2">
            {roadmap.completedPhases} of {roadmap.totalPhases} Phases Completed
          </p>
        </div>

        {/* Right Column (9/12): Horizontal Phase Timeline */}
        <div className="lg:col-span-9 overflow-x-auto pb-2">
          <div className="flex items-start justify-between min-w-[560px] gap-2">
            {roadmap.phases.map((phase, idx) => {
              const isCompleted = phase.status === "Completed";
              const isCurrent = phase.status === "Current";
              const isLast = idx === roadmap.phases.length - 1;

              return (
                <div key={phase.id} className="flex-1 flex flex-col items-center relative">
                  {/* Connector line */}
                  {!isLast && (
                    <div
                      className={`hidden sm:block absolute top-4 left-1/2 w-full h-0.5 ${
                        isCompleted ? "bg-emerald-500" : "bg-gray-200 dark:bg-zinc-800"
                      }`}
                    />
                  )}

                  {/* Step Circle */}
                  <div
                    className={`relative z-10 size-8 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-colors ${
                      isCompleted
                        ? "bg-emerald-500 border-emerald-500 text-white"
                        : isCurrent
                        ? "bg-blue-50 dark:bg-blue-950 border-blue-600 text-blue-600 dark:text-blue-400 ring-4 ring-blue-100 dark:ring-blue-900/40"
                        : "bg-white dark:bg-zinc-900 border-gray-300 dark:border-zinc-700 text-gray-400"
                    }`}
                  >
                    {isCompleted ? <Check className="size-4" /> : idx + 1}
                  </div>

                  {/* Phase Label */}
                  <div className="mt-2.5 text-center px-1.5">
                    <p
                      className={`text-xs font-semibold leading-snug ${
                        isCompleted
                          ? "text-emerald-700 dark:text-emerald-400"
                          : isCurrent
                          ? "text-blue-700 dark:text-blue-400"
                          : "text-gray-400 dark:text-gray-500"
                      }`}
                    >
                      {phase.name}
                    </p>
                    <span
                      className={`inline-block mt-1 text-[10px] font-medium px-2 py-0.5 rounded-full ${
                        isCompleted
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : isCurrent
                          ? "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                          : "bg-gray-100 text-gray-500 dark:bg-zinc-800 dark:text-gray-400"
                      }`}
                    >
                      {isCurrent ? "Current Phase" : phase.status}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Card Footer */}
      <div className="px-5 py-3 bg-gray-50/70 dark:bg-zinc-900/40 border-t border-gray-100 dark:border-border flex items-center gap-2 text-xs text-muted-foreground">
        <Info className="size-3.5 shrink-0 text-blue-500" />
        <span>
          Note: Completing a roadmap phase represents milestone achievement and does not automatically equal individual course completion.
        </span>
      </div>
    </section>
  );
};
