import { Checkbox } from "@/components/ui/checkbox";

interface RowSelectionProps {
  id: string | number;
  table: any;
  disabled?: boolean;
}

export function RowSelection({ id, table, disabled = false }: RowSelectionProps) {
  const checked = table.selected?.includes(id) || false;

  return (
    <Checkbox
      checked={checked}
      disabled={disabled}
      onCheckedChange={() => {
        if (disabled) return;
        table.setSelected((prev: any[]) =>
          checked ? prev.filter((x) => x !== id) : [...prev, id]
        );
      }}
      aria-label="Select row"
    />
  );
}
