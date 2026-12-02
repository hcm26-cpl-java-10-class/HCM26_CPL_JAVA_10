import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { ClassKpi, useClassStatistics } from "@/hooks/useClassInsights";

export function ClassKpiCards({ active, onSelect, query }: {
    active: ClassKpi; onSelect: (kpi: ClassKpi) => void; query: ReturnType<typeof useClassStatistics>;
}) {
    const cards = [
        { key: "all", label: "Tổng số lớp", field: "totalClasses" },
        { key: "inProgress", label: "Đang đào tạo", field: "inProgress" },
        { key: "upcoming", label: "Sắp khai giảng", field: "upcomingClasses" },
        { key: "completed", label: "Đã hoàn thành", field: "completedClasses" },
    ] as const;
    return <section aria-label="Thống kê lớp học" className="space-y-3 border-b p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
            <div><h2 className="font-semibold">Tổng quan lớp học</h2>
                <p className="text-xs text-muted-foreground">Lớp sắp khai giảng gồm lớp đang lập kế hoạch hoặc đã phân công, có ngày bắt đầu từ hôm nay đến 30 ngày tới. Số lớp hoàn thành gồm cả lớp đã đóng.
                    {query.data && ` Thống kê ngày ${query.data.asOf} (${query.data.timezone}).`}</p></div>
            <Button variant="ghost" size="sm" aria-label="Làm mới thống kê lớp" disabled={query.isFetching} onClick={() => void query.refetch()}>
                <RefreshCw className={cn("size-4", query.isFetching && "animate-spin")} /> Làm mới
            </Button>
        </div>
        {query.isError ? <div role="alert" className="rounded-md border border-destructive p-3 text-sm">
            Không thể tải thống kê lớp. <Button variant="link" onClick={() => void query.refetch()}>Tải lại thống kê</Button>
        </div> : <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {cards.map(card => <button key={card.key} type="button" aria-pressed={active === card.key}
                aria-label={card.label} disabled={query.isPending} onClick={() => onSelect(card.key)}
                className={cn("rounded-lg border bg-card p-4 text-left transition-colors hover:bg-muted focus-visible:outline-2",
                    active === card.key && "border-primary bg-primary/5 ring-1 ring-primary")}>
                <span className="block text-sm text-muted-foreground">{card.label}</span>
                {query.isPending ? <Skeleton className="mt-2 h-8 w-16" />
                    : <span className="mt-2 block text-3xl font-semibold tabular-nums">{query.data[card.field]}</span>}
            </button>)}
        </div>}
        {query.data?.totalClasses === 0 && <p className="text-sm text-muted-foreground">Chưa có lớp đang sử dụng.</p>}
    </section>;
}
