import { useEffect, useId, useRef } from "react";

export function Button({
  as: Component = "button",
  variant = "primary",
  className = "",
  ...props
}) {
  return (
    <Component
      type={Component === "button" ? "button" : undefined}
      className={`ui-button ${className}`}
      data-variant={variant}
      {...props}
    />
  );
}

export function Card({ className = "", ...props }) {
  return <div className={`ui-card ${className}`} {...props} />;
}

export function PageHeader({ title, description, action }) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1>{title}</h1>
        {description && <p className="mt-1 text-gray-500">{description}</p>}
      </div>
      {action}
    </header>
  );
}

const tones = {
  neutral: "bg-gray-100 text-gray-700",
  info: "bg-blue-50 text-blue-800",
  success: "bg-emerald-50 text-emerald-800",
  warning: "bg-amber-50 text-amber-900",
  danger: "bg-red-50 text-red-800",
};

export function Badge({ tone, children }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${tones[tone] ?? tones.neutral}`}
    >
      {children}
    </span>
  );
}

function FormField({
  as: Control,
  label,
  hint,
  error,
  id,
  className = "",
  ...props
}) {
  const generated = useId();
  const fieldId = id ?? generated;
  return (
    <div className="grid gap-1.5">
      <label className="font-medium" htmlFor={fieldId}>
        {label}
      </label>
      <Control
        {...props}
        id={fieldId}
        className={`ui-input ${className}`}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? `${fieldId}-note` : undefined}
      />
      {(error || hint) && (
        <p
          id={`${fieldId}-note`}
          role={error ? "alert" : undefined}
          className={error ? "text-xs text-red-800" : "ui-caption"}
        >
          {error || hint}
        </p>
      )}
    </div>
  );
}

export function Input(props) {
  return <FormField as="input" {...props} />;
}

export function Select(props) {
  return <FormField as="select" {...props} />;
}

export function DataTable({ caption, children }) {
  return (
    <div
      className="overflow-x-auto"
      role="region"
      aria-label={caption}
      tabIndex={0}
    >
      <table className="ui-table">
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  );
}

export function Tabs({ label, items, value, onChange }) {
  const prefix = useId();
  function navigate(event, index) {
    const next = {
      ArrowRight: (index + 1) % items.length,
      ArrowLeft: (index + items.length - 1) % items.length,
      Home: 0,
      End: items.length - 1,
    }[event.key];
    if (!Number.isInteger(next)) return;
    event.preventDefault();
    event.currentTarget.parentElement.children[next].focus();
    onChange(items[next].id);
  }
  return (
    <>
      <div
        role="tablist"
        aria-label={label}
        className="flex overflow-x-auto border-b border-gray-100"
      >
        {items.map((item, index) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            className="ui-tab"
            id={`${prefix}-tab-${item.id}`}
            aria-controls={`${prefix}-panel-${item.id}`}
            aria-selected={item.id === value}
            tabIndex={item.id === value ? 0 : -1}
            onKeyDown={(event) => navigate(event, index)}
            onClick={() => onChange(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {items.map((item) => (
        <div
          key={item.id}
          role="tabpanel"
          id={`${prefix}-panel-${item.id}`}
          aria-labelledby={`${prefix}-tab-${item.id}`}
          hidden={item.id !== value}
          tabIndex={0}
        >
          {item.content}
        </div>
      ))}
    </>
  );
}

export function Modal({ open, onClose, title, children }) {
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (open) dialog.showModal();
    return () => dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="ui-card"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="ui-title" id={titleId}>
          {title}
        </h2>
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>
      {children}
    </dialog>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="space-y-3 py-10 text-center">
      <h2 className="ui-title">{title}</h2>
      {description && <p className="text-gray-500">{description}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ children, onRetry }) {
  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-3 rounded-xl bg-red-50 p-4 text-red-800"
    >
      <p>{children}</p>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function Skeleton({ className = "h-4 w-full" }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-lg bg-gray-100 ${className}`}
    />
  );
}
