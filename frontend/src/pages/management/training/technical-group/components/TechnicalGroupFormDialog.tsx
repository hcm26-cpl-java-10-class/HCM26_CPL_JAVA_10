import { useEffect } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { TechnicalGroupItem } from "@/types/features/technical-group";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  technicalGroupFormSchema,
  type TechnicalGroupFormInput,
  type TechnicalGroupFormValues,
} from "@/schemas/technical-group.schema";
import { useTechnicalGroupMutations } from "@/hooks/useTechnicalGroups";
import { describeApiError } from "@/utils/api-error.utils";

interface TechnicalGroupFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingGroup: TechnicalGroupItem | null;
  onSaved?: (saved: TechnicalGroupItem) => void;
}

export function TechnicalGroupFormDialog({
  open,
  onOpenChange,
  editingGroup,
  onSaved,
}: TechnicalGroupFormDialogProps) {
  const { createTechnicalGroup, updateTechnicalGroup } = useTechnicalGroupMutations();

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<TechnicalGroupFormInput, unknown, TechnicalGroupFormValues>({
    resolver: zodResolver(technicalGroupFormSchema),
    defaultValues: {
      code: "",
      name: "",
      displayOrder: 0,
      description: "",
      isActive: true,
    },
  });

  useEffect(() => {
    if (!open) return;
    if (editingGroup) {
      reset({
        code: editingGroup.code,
        name: editingGroup.name,
        displayOrder: editingGroup.displayOrder ?? 0,
        description: editingGroup.description || "",
        isActive: editingGroup.isActive,
      });
    } else {
      reset({
        code: "",
        name: "",
        displayOrder: 0,
        description: "",
        isActive: true,
      });
    }
  }, [open, editingGroup, reset]);

  const [watchedCode, watchedName, watchedDesc] = useWatch({
    control,
    name: ["code", "name", "description"],
  });

  const onSubmit = async (values: TechnicalGroupFormValues) => {
    try {
      const payload = {
        code: values.code,
        name: values.name,
        displayOrder: values.displayOrder,
        description: values.description || "",
        isActive: values.isActive,
      };

      if (editingGroup) {
        const updated = await updateTechnicalGroup.mutateAsync({
          id: editingGroup.id,
          data: payload,
        });
        toast.success("Technical group updated successfully");
        onOpenChange(false);
        onSaved?.(updated);
      } else {
        const created = await createTechnicalGroup.mutateAsync(payload);
        toast.success("Technical group created successfully");
        onOpenChange(false);
        onSaved?.(created);
      }
    } catch (error) {
      toast.error(describeApiError(error, "Failed to save technical group").message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-950">
        <DialogHeader className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <DialogTitle className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {editingGroup ? "Edit Technical Group" : "Create Technical Group"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Code <span className="text-slate-900 dark:text-slate-100">*</span>
                  </Label>
                  <span className="text-[10px] font-mono text-slate-500">
                    {(watchedCode || "").length}/50
                  </span>
                </div>
                <Input
                  placeholder="e.g. JAVA"
                  maxLength={50}
                  {...register("code", {
                    onChange: (e) => {
                      e.target.value = e.target.value.toUpperCase();
                    },
                  })}
                  className="font-mono uppercase text-xs"
                />
                {errors.code && (
                  <p className="text-[11px] text-slate-700 dark:text-slate-300 font-medium">
                    {errors.code.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Name <span className="text-slate-900 dark:text-slate-100">*</span>
                  </Label>
                  <span className="text-[10px] font-mono text-slate-500">
                    {(watchedName || "").length}/100
                  </span>
                </div>
                <Input
                  placeholder="e.g. Java"
                  maxLength={100}
                  {...register("name")}
                  className="text-xs"
                />
                {errors.name && (
                  <p className="text-[11px] text-slate-700 dark:text-slate-300 font-medium">
                    {errors.name.message}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Display Order
                </Label>
                <Input
                  type="number"
                  min={0}
                  {...register("displayOrder")}
                  className="font-mono text-xs h-9"
                />
                {errors.displayOrder && (
                  <p className="text-[11px] text-slate-700 dark:text-slate-300 font-medium">
                    {errors.displayOrder.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Status
                </Label>
                <Controller
                  name="isActive"
                  control={control}
                  render={({ field }) => (
                    <Select
                      value={field.value ? "ACTIVE" : "INACTIVE"}
                      onValueChange={(v) => field.onChange(v === "ACTIVE")}
                    >
                      <SelectTrigger className="w-full h-9 text-xs">
                        <SelectValue placeholder="Select status..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ACTIVE">Active</SelectItem>
                        <SelectItem value="INACTIVE">Inactive</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Description
                </Label>
                <span className="text-[10px] font-mono text-slate-500">
                  {(watchedDesc || "").length}/500
                </span>
              </div>
              <Textarea
                rows={3}
                maxLength={500}
                placeholder="Scope of technologies or training focus..."
                {...register("description")}
                className="text-xs resize-y min-h-[78px]"
              />
              {errors.description && (
                <p className="text-[11px] text-slate-700 dark:text-slate-300 font-medium">
                  {errors.description.message}
                </p>
              )}
            </div>
          </div>

          <DialogFooter className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 flex justify-end gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSubmitting}
              className="bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
            >
              {editingGroup ? "Save Changes" : "Create Group"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
