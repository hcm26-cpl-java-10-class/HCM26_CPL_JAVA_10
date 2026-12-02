import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { TemplateCategory } from "@/types/features/project-template-category";
import { AlertCircle, Loader2 } from "lucide-react";
import { useState } from "react";
import { getTemplateError } from "../project-template/project-template.utils";

export type CategoryAction = { mode: "create" } | { mode: "edit" | "delete"; category: TemplateCategory };

export function CategoryDialog({ action, pending, error, onClose, onSubmit }: {
  action: CategoryAction;
  pending: boolean;
  error: unknown;
  onClose: () => void;
  onSubmit: (name: string) => void;
}) {
  const [name, setName] = useState(action.mode === "create" ? "" : action.category.name);
  const deleting = action.mode === "delete";
  const result = error ? getTemplateError(error) : undefined;
  const title = deleting ? "Delete category" : action.mode === "edit" ? "Edit category" : "Add category";
  return <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg" onEscapeKeyDown={event => { if (pending) event.preventDefault(); }}>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{deleting
          ? "This category will be removed from the manual and AI template dropdowns."
          : "Categories created here are available to manual and AI template creation in your tenant."}</DialogDescription>
      </DialogHeader>
      <form className="grid min-w-0 gap-5" onSubmit={event => { event.preventDefault(); if (!pending) onSubmit(name.trim()); }}>
        {deleting ? <p className="break-words text-sm">Delete <strong>{action.category.name}</strong>? This category is not used by any existing template.</p>
          : <div className="grid gap-2">
            <Label htmlFor="category-name">Category name <span aria-hidden>*</span></Label>
            <Input id="category-name" value={name} onChange={event => setName(event.target.value)}
              required maxLength={255} disabled={pending} autoFocus placeholder="Enter a category name"
              aria-invalid={!!result?.fields.name} aria-describedby="category-name-help" />
            <p id="category-name-help" className="text-xs text-muted-foreground">1–255 characters. Category names must be unique in your tenant.</p>
          </div>}
        {result && <Alert variant="destructive" role="alert"><AlertCircle /><AlertDescription>{result.message}</AlertDescription></Alert>}
        <DialogFooter className="gap-2 border-t pt-4">
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>Cancel</Button>
          <Button type="submit" disabled={pending || !name.trim()}>
            {pending && <Loader2 className="size-4 animate-spin" />}{deleting ? "Delete category" : "Save category"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
