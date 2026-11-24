import { GripVertical } from "lucide-react";
import { TooltipWrapper } from "@/components/datatable/common/TooltipWrapper";
import { Button } from "@/components/ui/button";
import type { ReactNode } from "react";

interface ActionButtonProps {
  onClick: () => void;
  title?: string;
  tooltip?: string;
  variant?: "outline" | "ghost" | "default" | "destructive" | "secondary";
  icon?: ReactNode;
  disabled?: boolean;
  className?: string;
}

const ActionButton = ({
  onClick,
  title,
  tooltip = "Action",
  variant = "outline",
  icon = <GripVertical size={10} className="text-gray-500" />,
  disabled = false,
  className,
}: ActionButtonProps) => {
  const button = (
    <Button
      variant={variant || "outline"}
      size={title ? "default" : "icon"}
      onClick={onClick}
      disabled={disabled}
      aria-label={title ?? tooltip}
      className={className}
    >
      {icon}
      {title && <span className="px-1">{title}</span>}
    </Button>
  );

  return (
    <TooltipWrapper content={tooltip}>
      {disabled ? (
        <span
          className="inline-flex"
          tabIndex={0}
          aria-label={title ?? tooltip}
          title={tooltip}
        >
          {button}
        </span>
      ) : (
        button
      )}
    </TooltipWrapper>
  );
};

export default ActionButton;
