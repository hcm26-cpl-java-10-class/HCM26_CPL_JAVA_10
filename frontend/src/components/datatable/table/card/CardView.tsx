import type { FieldSchema } from "@/types/common/datatable";
import type { EntityCardLayout, EntityCardRendererProps } from "@/types";
import { CardItem } from "./CardItem";
import { CardSelectAllBar } from "./CardSelectAllBar";

interface CardViewProps {
  table: any;
  onRowClick?: (row: any) => void;
  showActions?: boolean;
  renderRowActions?: (row: any) => React.ReactNode;
  onView: (row: any) => void;
  onEdit: (row: any) => void;
  onDelete: (row: any) => void;
  onBooleanToggle: (id: any, fieldName: string, newValue: boolean) => void;
  disableBooleanToggle?: boolean;
  selectable?: boolean;
  isRowSelectable?: (row: unknown) => boolean;
  showIndex?: boolean;
  renderCard?: (props: EntityCardRendererProps) => React.ReactNode;
  /** "list" stacks full-width cards vertically instead of a responsive grid. */
  layout?: EntityCardLayout;
}

export function CardView({
  table,
  onRowClick,
  renderRowActions,
  onView,
  onEdit,
  onDelete,
  onBooleanToggle,
  showActions = true,
  disableBooleanToggle = false,
  selectable = true,
  isRowSelectable,
  showIndex = true,
  renderCard,
  layout = "grid",
}: CardViewProps) {
  const { schema } = table;

  const selectableRows = (table.data ?? []).filter(
    (row: any) => !isRowSelectable || isRowSelectable(row),
  );
  const allIds = selectableRows.map((row: any) => row[schema.idField]);
  const selectedCount =
    table.selected?.filter((id: any) => allIds.includes(id)).length ?? 0;
  const allSelected =
    allIds.length > 0 &&
    allIds.every((id: any) => table.selected?.includes(id));
  const someSelected = selectedCount > 0 && !allSelected;

  const toggleSelectAll = () => {
    if (!selectable) {
      return;
    }

    if (allSelected) {
      table.setSelected((prev: any[]) =>
        prev.filter((id: any) => !allIds.includes(id))
      );
    } else {
      table.setSelected((prev: any[]) => {
        const set = new Set([...prev, ...allIds]);
        return Array.from(set);
      });
    }
  };

  const toggleSelect = (id: any) => {
    if (!selectable) {
      return;
    }
    const row = table.data?.find((item: any) => item[schema.idField] === id);
    if (row && isRowSelectable && !isRowSelectable(row)) {
      return;
    }

    table.setSelected((prev: any[]) =>
      prev.includes(id) ? prev.filter((x: any) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="flex flex-col overflow-hidden h-full">
      {selectable && (
        <CardSelectAllBar
          totalCount={allIds.length}
          selectedCount={selectedCount}
          allSelected={allSelected}
          someSelected={someSelected}
          onToggleSelectAll={toggleSelectAll}
        />
      )}

      <div
        className={`${
          layout === "list"
            ? "flex flex-col gap-2"
            : "grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        } p-3 overflow-y-auto flex-1 transition-opacity ${table.isFetching ? "opacity-50" : ""
          }`}
      >
        {table.data?.map((row: any, idx: number) => {
          const id = row[schema.idField];
          const canSelect = !isRowSelectable || isRowSelectable(row);

          const cardProps: EntityCardRendererProps = {
            row,
            index: (table.page || 0) * (table.size || 10) + idx,
            idField: schema.idField,
            isSelected: selectable && canSelect ? table.selected?.includes(id) || false : false,
            showActions,
            selectable: selectable && canSelect,
            showIndex,
            visibleFields: table.visibleFields as FieldSchema[],
            relationOptions: table.relationOptions,
            onSelect: canSelect ? toggleSelect : () => {},
            onRowClick,
            renderRowActions,
            onView,
            onEdit,
            onDelete,
            disableBooleanToggle,
            onBooleanToggle,
          };

          if (renderCard) {
            return (
              <div
                key={id}
                className={layout === "list" ? "w-full shrink-0" : undefined}
              >
                {renderCard(cardProps)}
              </div>
            );
          }

          return (
            <CardItem
              key={id}
              canSelect={canSelect}
              {...cardProps}
            />
          );
        })}
      </div>
    </div>
  );
}
