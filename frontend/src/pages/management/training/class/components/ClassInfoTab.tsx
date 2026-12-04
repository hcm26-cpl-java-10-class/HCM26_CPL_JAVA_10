import { ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import type { ExternalClass } from "@/types";
import { classProgramLabel, trainingValue } from "./class-display";
import { formatDate } from "@/utils/session.utils";
import { ClassReadinessPanel } from "./ClassReadinessPanel";
import { ClassApprovalPanel } from "./ClassApprovalPanel";

interface InfoField {
    label: string;
    value?: ReactNode;
}

function displayValue(value?: ReactNode): ReactNode {
    if (value === null || value === undefined) return "—";
    if (typeof value === "string" && value.trim() === "") return "—";
    return value;
}

export function ClassInfoTab({ classItem, onNavigate = () => {} }: { classItem: ExternalClass; onNavigate?: (tab: string) => void }) {
    const [open, setOpen] = useState(true);

    const trainingProgram =
        classItem.trainingProgram ||
        classItem.program ||
        classProgramLabel(classItem.programId);

    const generalFields: InfoField[] = [
        // Row 1
        { label: "Tên lớp học", value: classItem.name || classItem.code },
        { label: "Loại hình triển khai", value: trainingValue(classItem.deliveryType) },
        { label: "Đối tượng", value: trainingValue(classItem.traineeType) },
        // Row 2
        { label: "Hình thức đào tạo", value: trainingValue(classItem.formatType) },
        { label: "Kỹ năng", value: classItem.skills },
        { label: "Chương trình đào tạo", value: trainingProgram },
        // Row 3
        { label: "Khu vực", value: classItem.site },
        { label: "Địa điểm", value: classItem.location },
        { label: "Ngày bắt đầu dự kiến", value: classItem.startDate ? formatDate(classItem.startDate) : undefined },
        // Row 4
        { label: "Ngày kết thúc dự kiến", value: classItem.endDate ? formatDate(classItem.endDate) : undefined },
        {
            label: "Sĩ số dự kiến",
            value: classItem.plannedSize != null ? String(classItem.plannedSize) : undefined,
        },
        { label: "Loại môn học", value: classItem.subjectType },
        // Row 5
        { label: "Doanh thu dự kiến", value: classItem.plannedRevenue },
        { label: "Phạm vi", value: classItem.scope },
        { label: "Nhà cung cấp/đối tác", value: classItem.supplierPartner },
        // Row 6
        { label: "Chương trình trọng điểm", value: classItem.keyProgram },
        { label: "Kỹ sư phần mềm toàn cầu", value: classItem.globalSe },
        { label: "Giới thiệu việc làm", value: classItem.jobRecommendation },
    ];

    return (
        <div className="space-y-4">
            <Collapsible open={open} onOpenChange={setOpen} className="overflow-hidden rounded-lg border bg-card">
                <CollapsibleTrigger className="flex w-full items-center justify-between bg-muted/30 px-4 py-3 text-left text-sm font-semibold hover:bg-muted/50">
                    <span>Thông tin chung</span>
                    <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
                </CollapsibleTrigger>

                <CollapsibleContent>
                    <dl className="grid grid-cols-1 border-t md:grid-cols-3">
                        {generalFields.map((field, index) => (
                            <div
                                key={field.label}
                                className={cn(
                                    "grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)] items-baseline gap-3 border-b px-4 py-3 text-sm",
                                    "md:border-r md:[&:nth-child(3n)]:border-r-0",
                                    index >= generalFields.length - 3 && "md:border-b-0",
                                    index === generalFields.length - 1 && "border-b-0",
                                )}
                            >
                                <dt className="font-medium text-muted-foreground">{field.label}</dt>
                                <dd className="break-words font-semibold text-foreground">{displayValue(field.value)}</dd>
                            </div>
                        ))}
                    </dl>
                </CollapsibleContent>
            </Collapsible>
            <ClassReadinessPanel classItem={classItem} onNavigate={onNavigate} />
            <ClassApprovalPanel key={classItem.id} classId={classItem.id} />
        </div>
    );
}

export default ClassInfoTab;
