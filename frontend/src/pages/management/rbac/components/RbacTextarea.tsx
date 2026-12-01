import * as React from "react";
import { cn } from "@/lib/utils";

type RbacTextareaProps = React.ComponentProps<"textarea"> & {
  characterLimit?: number;
  onLimitAttempt?: (attempted: boolean) => void;
  onValueClamp?: (value: string) => void;
};

/** Textarea sizing for RBAC forms; deliberately avoids the shared content-sized default. */
const RbacTextarea = React.forwardRef<HTMLTextAreaElement, RbacTextareaProps>(
  (
    {
      className,
      characterLimit,
      onLimitAttempt,
      onValueClamp,
      onBeforeInput,
      onChange,
      onCompositionUpdate,
      onCompositionEnd,
      ...props
    },
    ref,
  ) => {
    const clampValue = (element: HTMLTextAreaElement) => {
      if (characterLimit == null) return;
      const rawValue = element.value;
      if (rawValue.length > characterLimit) {
        const cursor = Math.min(element.selectionStart ?? characterLimit, characterLimit);
        element.value = rawValue.slice(0, characterLimit);
        element.setSelectionRange(cursor, cursor);
        onValueClamp?.(element.value);
        onLimitAttempt?.(true);
      } else if (rawValue.length < characterLimit) {
        onLimitAttempt?.(false);
      }
    };

    return (
      <textarea
        ref={ref}
        wrap="soft"
        {...props}
        onBeforeInput={(event) => {
          onBeforeInput?.(event);
          if (event.defaultPrevented || characterLimit == null) return;
          const nativeEvent = event.nativeEvent as InputEvent;
          const target = event.currentTarget;
          const hasSelection = (target.selectionEnd ?? 0) > (target.selectionStart ?? 0);
          const isInsertion = nativeEvent.inputType.startsWith("insert") || nativeEvent.data != null;
          if (isInsertion && target.value.length >= characterLimit && !hasSelection) {
            event.preventDefault();
            onLimitAttempt?.(true);
          }
        }}
        onChange={(event) => {
          clampValue(event.currentTarget);
          onChange?.(event);
        }}
        onCompositionUpdate={(event) => {
          clampValue(event.currentTarget);
          onCompositionUpdate?.(event);
        }}
        onCompositionEnd={(event) => {
          clampValue(event.currentTarget);
          onCompositionEnd?.(event);
        }}
        className={cn(
          "block w-full min-w-0 max-w-full h-28 min-h-28 max-h-28 resize-none [field-sizing:fixed] overflow-y-auto overflow-x-hidden whitespace-pre-wrap break-words [overflow-wrap:anywhere] rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs transition-[color,box-shadow] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:aria-invalid:ring-destructive/40",
          className,
        )}
      />
    );
  },
);

RbacTextarea.displayName = "RbacTextarea";

export { RbacTextarea };
