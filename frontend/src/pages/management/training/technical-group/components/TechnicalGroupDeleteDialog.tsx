import { toast } from "sonner";
import { AlertTriangle, Loader2, ShieldAlert, Trash2 } from "lucide-react";
import type { TechnicalGroupItem } from "@/types/features/technical-group";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTechnicalGroupMutations } from "@/hooks/useTechnicalGroups";
import { describeApiError } from "@/utils/api-error.utils";

interface TechnicalGroupDeleteDialogProps {
  group: TechnicalGroupItem | null;
  onClose: () => void;
}

export function TechnicalGroupDeleteDialog({
  group,
  onClose,
}: TechnicalGroupDeleteDialogProps) {
  const { deleteTechnicalGroup } = useTechnicalGroupMutations();
  const isDeleting = deleteTechnicalGroup.isPending;

  const handleConfirmDelete = async () => {
    if (!group) return;
    try {
      await deleteTechnicalGroup.mutateAsync(group.id);
      toast.success(`Technical group ${group.code} deleted successfully`);
      onClose();
    } catch (error) {
      if (error instanceof Error && error.message === "TECHNICAL_GROUP_REFERENCED") {
        toast.error(
          `Cannot delete ${group.name}. It is referenced by topics or training programs. Please deactivate it instead.`
        );
        onClose();
        return;
      }
      toast.error(describeApiError(error, "Failed to delete technical group").message);
    }
  };

  return (
    <Dialog
      open={!!group}
      onOpenChange={(open) => {
        if (!open && !isDeleting) onClose();
      }}
    >
      <DialogContent className="sm:max-w-[460px] p-0 overflow-hidden border border-slate-200 dark:border-slate-800 shadow-xl bg-white dark:bg-slate-950">
        <DialogHeader className="px-6 pt-6 pb-4">
          <div className="flex items-start gap-3.5">
            <div className="size-10 rounded-full bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100 flex items-center justify-center shrink-0">
              <AlertTriangle className="size-5" />
            </div>
            <div className="space-y-1">
              <DialogTitle className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Delete Technical Group
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Are you sure you want to permanently delete this technical group?
              </DialogDescription>
            </div>
          </div>

          {group && (
            <div className="mt-4 space-y-3">
              <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 px-2 py-0.5 rounded">
                    {group.code}
                  </span>
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {group.name}
                  </span>
                </div>
                {group.description && (
                  <p className="text-[11px] text-slate-500 line-clamp-2">{group.description}</p>
                )}
              </div>

              <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                <ShieldAlert className="size-4 text-slate-600 dark:text-slate-400 shrink-0 mt-0.5" />
                <p className="text-[11px] leading-relaxed">
                  <strong>Integrity Guard:</strong> Groups currently used by Topics or Training
                  Programs cannot be deleted. Set status to Inactive instead.
                </p>
              </div>
            </div>
          )}
        </DialogHeader>

        <DialogFooter className="bg-slate-50/80 dark:bg-slate-900/50 px-6 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isDeleting}
            onClick={onClose}
            className="text-xs h-8"
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={isDeleting}
            onClick={handleConfirmDelete}
            className="bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200 gap-1.5 text-xs h-8 font-medium"
          >
            {isDeleting ? (
              <>
                <Loader2 className="size-3.5 animate-spin" /> Deleting...
              </>
            ) : (
              <>
                <Trash2 className="size-3.5" /> Delete Group
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
