import { TableCell } from "@/components/ui/table";
import { Switch } from "@/components/ui/switch";
import { TooltipWrapper } from "@/components/datatable/common/TooltipWrapper";
import { TruncatedText } from "@/components/datatable/common/TruncatedText";
import { iconMap } from "@/components/datatable/iconMap";
import type { FieldSchema } from "@/types";
import { OverflowBadges } from "./OverflowBadges";
import { formatDateValue } from "./dateFormat";

export type { DateFormatKey } from "./dateFormat";
export { DATE_FORMAT_CYCLE, DATE_FORMAT_LABELS, formatDateValue } from "./dateFormat";
export { OverflowBadges } from "./OverflowBadges";

interface CellRendererProps {
  field: FieldSchema;
  value: any;
  row?: any;
  relationOptions?: Record<string, any[]>;
  onBooleanToggle?: (fieldName: string, newValue: boolean) => void;
  disableBooleanToggle?: boolean;
  dateFormat?: import("./dateFormat").DateFormatKey;
}

export function CellRenderer({
  field,
  value,
  row,
  relationOptions = {},
  onBooleanToggle,
  disableBooleanToggle = false,
  dateFormat,
}: CellRendererProps) {
  if (field.renderCell) {
    return <TableCell>{field.renderCell(value, row)}</TableCell>;
  }

  if (field.type === "boolean") {
    const labels = field.booleanLabels || { true: "Yes", false: "No" };
    const label = value ? labels.true : labels.false;
    const rowToggleDisabled = field.booleanToggleDisabled?.(row) ?? false;
    const disableToggle =
      disableBooleanToggle || rowToggleDisabled || !onBooleanToggle || !!field.dynamicChild;
    const tooltip = rowToggleDisabled
      ? field.booleanToggleDisabledTooltip || label
      : label;

    return (
      <TableCell>
        <TooltipWrapper content={tooltip}>
          <div className="inline-flex">
            <Switch
              checked={!!value}
              disabled={disableToggle}
              onCheckedChange={(checked) =>
                onBooleanToggle?.(field.name, checked)
              }
              className="data-[state=checked]:bg-primary data-[state=unchecked]:bg-primary/40"
            />
          </div>
        </TooltipWrapper>
      </TableCell>
    );
  }

  if (field.type === "icon" || field.name === "icon") {
    const iconKey = value?.toString();
    const Icon =
      iconKey && iconKey in iconMap
        ? iconMap[iconKey as keyof typeof iconMap]
        : null;

    return (
      <TableCell>
        {Icon ? (
          <TooltipWrapper content={iconKey || "—"}>
            <span className="inline-flex items-center">
              <Icon className="h-4 w-4 text-muted-foreground" />
            </span>
          </TooltipWrapper>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </TableCell>
    );
  }

  if (field.name === "createdBy" || field.name === "updatedBy") {
    const users: any[] = relationOptions[field.name] ?? [];
    const matchedUser = users.find(
      (u) => u?.id?.toString() === value?.toString()
    );
    const displayText = matchedUser?.email ?? String(value ?? "—");

    return (
      <TableCell>
        <TruncatedText content={displayText} bold={field.bold} />
      </TableCell>
    );
  }

  if (field.type === "relation" && field.relation) {
    const options: any[] = relationOptions[field.name] ?? [];
    const { valueField, labelField, multiple } = field.relation;

    if (multiple && Array.isArray(value)) {
      const matched = value
        .map((v: any) =>
          options.find((opt) => opt[valueField]?.toString() === v?.toString())
        )
        .filter(Boolean);
      return (
        <TableCell>
          {matched.length > 0 ? (
            <OverflowBadges
              items={matched}
              labelField={labelField}
              valueField={valueField}
            />
          ) : (
            <span className="text-muted-foreground">—</span>
          )}
        </TableCell>
      );
    }

    const matched = options.find(
      (opt) => opt[valueField]?.toString() === value?.toString()
    );
    const displayText = matched ? matched[labelField] : (value ?? "—");
    return (
      <TableCell>
        <TruncatedText content={String(displayText)} bold={field.bold} />
      </TableCell>
    );
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return (
        <TableCell>
          <span className="text-muted-foreground">—</span>
        </TableCell>
      );
    }

    const firstItem = value[0];
    if (typeof firstItem === "object" && firstItem !== null) {
      if ("content" in firstItem) {
        const optionsText = value
          .map((opt: any, idx: number) =>
            `${String.fromCharCode(65 + idx)}. ${opt.content}${opt.correct ? " ✓" : ""}`
          )
          .join("\n");

        return (
          <TableCell>
            <TooltipWrapper content={optionsText}>
              <span className="text-muted-foreground cursor-help">
                {value.length} option{value.length !== 1 ? "s" : ""}
              </span>
            </TooltipWrapper>
          </TableCell>
        );
      }
    }

    return (
      <TableCell>
        <TruncatedText content={value.join(", ")} bold={field.bold} />
      </TableCell>
    );
  }

  const optionLabel =
    field.type === "select"
      ? field.options?.find((option) => option.value?.toString() === value?.toString())?.label
      : undefined;
  const displayValue = optionLabel ?? value ?? "—";
  const displayStr =
    (field.type === "date" || field.type === "datetime") && value
      ? formatDateValue(value, dateFormat)
      : String(displayValue);

  return (
    <TableCell>
      <TruncatedText content={displayStr} bold={field.bold} />
    </TableCell>
  );
}
