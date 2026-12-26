"use client";

import clsx from "clsx";
import { X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { users } from "@/lib/seed";
import type { Priority } from "@/lib/types";

export const cn = clsx;

export function Avatar({ userId, size = 28, ring = true }: { userId: string; size?: number; ring?: boolean }) {
  const u = users.find((x) => x.id === userId);
  if (!u) return null;
  const initials = u.name.split(" ").map((p) => p[0]).join("").slice(0, 2);
  return (
    <span
      title={u.name}
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white", ring && "ring-2 ring-white")}
      style={{ width: size, height: size, background: u.color, fontSize: size * 0.38 }}
    >
      {initials}
    </span>
  );
}

export function AvatarStack({ ids, max = 3, size = 26 }: { ids: string[]; max?: number; size?: number }) {
  const shown = ids.slice(0, max);
  const rest = ids.length - shown.length;
  return (
    <div className="flex -space-x-2">
      {shown.map((id) => (
        <Avatar key={id} userId={id} size={size} />
      ))}
      {rest > 0 && (
        <span
          className="inline-flex items-center justify-center rounded-full bg-indigo-50 font-mono text-[10px] font-semibold text-indigo-600 ring-2 ring-white"
          style={{ width: size, height: size }}
        >
          +{rest}
        </span>
      )}
    </div>
  );
}

const PRIORITY_STYLE: Record<Priority, string> = {
  urgent: "bg-rose-50 text-rose-600",
  high: "bg-orange-50 text-orange-600",
  medium: "bg-indigo-50 text-indigo-600",
  low: "bg-emerald-50 text-emerald-600",
};
export const PRIORITY_LABEL: Record<Priority, string> = { urgent: "Urgent", high: "High", medium: "Medium", low: "Low" };

export function PriorityBadge({ priority }: { priority: Priority }) {
  return <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-medium", PRIORITY_STYLE[priority])}>{PRIORITY_LABEL[priority]}</span>;
}

export function Pill({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-medium", className)}>{children}</span>;
}

export function Progress({ value, color, className }: { value: number; color?: string; className?: string }) {
  return (
    <div className={cn("well h-1.5 w-full overflow-hidden rounded-full", className)}>
      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.min(100, value)}%`, background: color ?? "var(--violet-grad)" }} />
    </div>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("glass rounded-[28px] p-5", className)}>{children}</div>;
}

export function CardTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between">
      <h3 className="text-[15px] font-semibold tracking-tight text-slate-900">{children}</h3>
      {action}
    </div>
  );
}

export function Button({
  children, variant = "primary", className, ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "outline" | "danger" }) {
  return (
    <button
      {...props}
      className={cn(
        "btn inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium disabled:opacity-50",
        variant === "primary" && "btn-smoke",
        variant === "ghost" && "text-slate-600 hover:bg-white/60",
        variant === "outline" && "btn-glass",
        variant === "danger" && "text-rose-600 hover:bg-rose-50",
        className,
      )}
    >
      {children}
    </button>
  );
}

const fieldBase =
  "rounded-2xl border border-white/70 bg-white/70 px-3.5 py-2 text-sm text-slate-900 shadow-[inset_0_1px_2px_rgba(20,30,60,0.06),0_0_0_0.5px_rgba(20,30,60,0.12)] outline-none backdrop-blur transition placeholder:text-slate-400 focus:bg-white focus:ring-4 focus:ring-indigo-100";
export const inputCls = `w-full ${fieldBase}`;
/** Compact field that sizes to its content (filters, toolbars). */
export const compactCls = `w-auto ${fieldBase}`;

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-slate-500">{label}</span>
      {children}
    </label>
  );
}

function useEscape(onClose: () => void) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEscape(onClose);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/20 backdrop-blur-[3px] sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal
        aria-label={title}
        className="glass-strong animate-pop w-full max-w-lg rounded-t-[32px] p-6 sm:rounded-[32px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-800">{title}</h2>
          <button aria-label="Close" onClick={onClose} className="btn rounded-full p-1.5 text-slate-400 hover:bg-white">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Drawer({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  useEscape(onClose);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/15 backdrop-blur-[3px] sm:p-3" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal
        className="glass-strong animate-slide-in h-full w-full max-w-xl overflow-y-auto sm:rounded-[32px]"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </aside>
    </div>
  );
}

export function EmptyState({ emoji, title, body, action }: { emoji: string; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="glass flex flex-col items-center justify-center rounded-[28px] px-6 py-12 text-center">
      <div className="mb-3 text-4xl">{emoji}</div>
      <p className="font-semibold text-slate-700">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-slate-500">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/**
 * Segmented control with a sliding glass indicator (the Monthly | Yearly switch of buttons-five-ways):
 * the pill slides with a slight overshoot, 0.35 s cubic-bezier(.3, 1.2, .5, 1).
 */
export function Segmented<T extends string>({
  options, value, onChange, className, size = "md",
}: {
  options: readonly { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
  size?: "sm" | "md";
}) {
  const track = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ x: number; w: number } | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      const el = track.current?.querySelector<HTMLButtonElement>(`[data-v="${CSS.escape(value)}"]`);
      if (el) setBox({ x: el.offsetLeft, w: el.offsetWidth });
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (track.current) ro.observe(track.current);
    return () => ro.disconnect();
  }, [value, options.length]);

  return (
    <div ref={track} role="tablist" className={cn("well relative inline-flex rounded-full p-1", className)}>
      {box && <span aria-hidden className="seg-indicator pill-on" style={{ transform: `translateX(${box.x}px)`, width: box.w }} />}
      {options.map((o) => (
        <button
          key={o.value}
          data-v={o.value}
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "btn relative z-[1] flex items-center gap-1.5 whitespace-nowrap font-medium transition-colors",
            size === "sm" ? "px-3 py-1 text-xs" : "px-3.5 py-1.5 text-sm",
            o.value === value ? "text-slate-900" : "text-slate-500 hover:text-slate-800",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
