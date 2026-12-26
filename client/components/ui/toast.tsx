"use client";

import { cn } from "@/lib/cn";
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

type ToastTone = "success" | "error" | "info" | "warning";

interface ToastItem {
  id: number;
  title: string;
  description?: string;
  tone: ToastTone;
}

type ToastInput = {
  title: string;
  description?: string;
  tone?: ToastTone;
};

type ToastFn = ((input: ToastInput) => void) & {
  success: (title: string, options?: { description?: string }) => void;
  error: (title: string, options?: { description?: string }) => void;
  info: (title: string, options?: { description?: string }) => void;
  warning: (title: string, options?: { description?: string }) => void;
};

interface ToastContextValue {
  toast: ToastFn;
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const toneStyles: Record<ToastTone, string> = {
  success: "border-success/35 bg-surface",
  error: "border-danger/35 bg-surface",
  info: "border-info/35 bg-surface",
  warning: "border-warning/40 bg-surface",
};

const toneIconColors: Record<ToastTone, string> = {
  success: "text-success",
  error: "text-danger",
  info: "text-info",
  warning: "text-warning",
};

const toneIcons: Record<ToastTone, typeof Info> = {
  success: CircleCheck,
  error: CircleAlert,
  info: Info,
  warning: TriangleAlert,
};

function ToastRow({
  item,
  onDismiss,
}: {
  item: ToastItem;
  onDismiss: (id: number) => void;
}) {
  useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(item.id), 5000);
    return () => window.clearTimeout(timer);
  }, [item.id, onDismiss]);

  const Icon = toneIcons[item.tone];
  const assertive = item.tone === "error" || item.tone === "warning";

  return (
    <output
      aria-live={assertive ? "assertive" : "polite"}
      className={cn(
        "pointer-events-auto flex w-full items-start gap-3 rounded-card border p-3.5 shadow-raised",
        toneStyles[item.tone],
      )}
    >
      <Icon
        className={cn("mt-0.5 size-4 shrink-0", toneIconColors[item.tone])}
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink">{item.title}</p>
        {item.description ? (
          <p className="mt-0.5 text-xs leading-5 text-muted">
            {item.description}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label="Dismiss notification"
        className="-mr-1.5 -mt-1 flex size-9 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-canvas hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/45"
      >
        <X className="size-3.5" aria-hidden />
      </button>
    </output>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const push = useCallback((input: ToastInput) => {
    setItems((current) => [
      ...current.slice(-3),
      {
        id: Date.now() + Math.random(),
        title: input.title,
        description: input.description,
        tone: input.tone ?? "info",
      },
    ]);
  }, []);

  const toast = useMemo<ToastFn>(
    () =>
      Object.assign(push, {
        success: (title: string, options?: { description?: string }) =>
          push({ title, ...options, tone: "success" }),
        error: (title: string, options?: { description?: string }) =>
          push({ title, ...options, tone: "error" }),
        info: (title: string, options?: { description?: string }) =>
          push({ title, ...options, tone: "info" }),
        warning: (title: string, options?: { description?: string }) =>
          push({ title, ...options, tone: "warning" }),
      }),
    [push],
  );

  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-4 bottom-0 z-100 flex flex-col gap-2 pb-[max(1rem,env(safe-area-inset-bottom))] sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-90 sm:pb-0">
        {items.map((item) => (
          <ToastRow key={item.id} item={item} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used inside ToastProvider");
  }
  return context;
}
