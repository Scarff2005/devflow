import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { classNames } from "../../lib/format";

export function Dropdown({
  label,
  trigger,
  children,
  align = "start",
  className,
  menuClassName,
}: {
  label: string;
  trigger: ReactNode;
  children: (close: () => void) => ReactNode;
  align?: "start" | "end";
  className?: string;
  menuClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={classNames("dropdown", className)}>
      <button
        type="button"
        className="dropdown__trigger"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        {trigger}
      </button>
      {open ? (
        <div
          role="menu"
          className={classNames("dropdown__menu", align === "end" && "dropdown__menu--end", menuClassName)}
        >
          {children(() => setOpen(false))}
        </div>
      ) : null}
    </div>
  );
}

export function DropdownItem({
  children,
  icon,
  onClick,
  tone = "default",
  disabled = false,
}: {
  children: ReactNode;
  icon?: ReactNode;
  onClick?: () => void;
  tone?: "default" | "danger";
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      className={classNames("dropdown__item", tone === "danger" && "dropdown__item--danger")}
      onClick={onClick}
      disabled={disabled}
    >
      {icon ? <span className="dropdown__icon">{icon}</span> : null}
      <span>{children}</span>
    </button>
  );
}

export function DropdownSeparator() {
  return <div className="dropdown__separator" role="separator" />;
}

export function DropdownLabel({ children }: { children: ReactNode }) {
  return <div className="dropdown__label">{children}</div>;
}
