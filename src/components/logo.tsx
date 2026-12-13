import { BookOpen } from "lucide-react";

export function Logo({ className = "", compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 font-[family-name:var(--font-display)] text-lg font-bold tracking-tight text-slate-900 ${className}`}>
      <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white shadow-sm shadow-brand-600/30">
        <BookOpen size={17} strokeWidth={2} />
      </span>
      <span className={compact ? "hidden sm:inline" : undefined}>TuitionHub</span>
    </span>
  );
}
