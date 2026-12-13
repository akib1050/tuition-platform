import { Atom, BookOpen, Calculator, FlaskConical, GraduationCap, Lightbulb, Pencil, Ruler, Sigma, Triangle, type LucideIcon } from "lucide-react";

/**
 * Exercise-book backdrop: ruled paper with a red margin line and margin doodles
 * (study objects) drifting slowly. Purely decorative: hidden from screen readers and
 * frozen when the visitor prefers reduced motion.
 */
type Doodle = { Icon?: LucideIcon; stamp?: string; top: string; left: string; size: number; r: number; t: number; d: number; dx: number; dy: number; tone?: "ink" | "margin" };

const FULL: Doodle[] = [
  { Icon: Pencil, top: "12%", left: "6%", size: 44, r: -28, t: 16, d: 0, dx: 12, dy: -16 },
  { Icon: BookOpen, top: "70%", left: "4%", size: 58, r: 8, t: 19, d: -4, dx: 10, dy: -12 },
  { Icon: Atom, top: "6%", left: "56%", size: 46, r: 0, t: 22, d: -2, dx: -14, dy: 12 },
  { Icon: Ruler, top: "84%", left: "38%", size: 54, r: 32, t: 18, d: -6, dx: 16, dy: -8 },
  { Icon: Calculator, top: "8%", left: "88%", size: 42, r: 12, t: 17, d: -3, dx: -10, dy: 14 },
  { Icon: Triangle, top: "58%", left: "92%", size: 40, r: -16, t: 21, d: -8, dx: -12, dy: -12 },
  { Icon: Lightbulb, top: "40%", left: "2%", size: 38, r: 10, t: 15, d: -5, dx: 8, dy: 10 },
  { Icon: Sigma, top: "88%", left: "70%", size: 36, r: -8, t: 20, d: -1, dx: -8, dy: -14 },
  { Icon: FlaskConical, top: "30%", left: "95%", size: 36, r: 14, t: 23, d: -7, dx: -10, dy: 10 },
  { Icon: GraduationCap, top: "92%", left: "14%", size: 46, r: -6, t: 18, d: -9, dx: 12, dy: -10 },
  { stamp: "A+", top: "86%", left: "52%", size: 46, r: -14, t: 24, d: -4, dx: 6, dy: 8, tone: "margin" },
];

const QUIET: Doodle[] = [
  { Icon: Pencil, top: "14%", left: "8%", size: 40, r: -28, t: 18, d: 0, dx: 10, dy: -12 },
  { Icon: BookOpen, top: "76%", left: "10%", size: 50, r: 8, t: 20, d: -4, dx: 8, dy: -10 },
  { Icon: Atom, top: "12%", left: "86%", size: 40, r: 0, t: 22, d: -2, dx: -10, dy: 10 },
  { Icon: Ruler, top: "80%", left: "84%", size: 46, r: 32, t: 19, d: -6, dx: -12, dy: -8 },
  { stamp: "A+", top: "46%", left: "92%", size: 40, r: -14, t: 24, d: -4, dx: -6, dy: 8, tone: "margin" },
];

export function StudyBackdrop({ variant = "full", margin = true }: { variant?: "full" | "quiet"; margin?: boolean }) {
  const doodles = variant === "full" ? FULL : QUIET;
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 -z-10 overflow-hidden ${margin ? "bg-ruled [--margin-x:0.625rem] sm:[--margin-x:4.5rem]" : "bg-ruled-quiet"}`}>
      {doodles.map((d, i) => (
        <span
          key={i}
          className={`doodle absolute ${d.tone === "margin" ? "text-margin/45" : "text-brand-600/20 dark:text-brand-500/30"} ${i > 5 ? "hidden md:block" : ""}`}
          style={{
            top: d.top, left: d.left,
            ["--r" as string]: `${d.r}deg`, ["--t" as string]: `${d.t}s`, ["--d" as string]: `${d.d}s`,
            ["--dx" as string]: `${d.dx}px`, ["--dy" as string]: `${d.dy}px`,
          }}
        >
          {d.Icon ? (
            <d.Icon size={d.size} strokeWidth={1.25} />
          ) : (
            <span
              className="flex items-center justify-center rounded-full border-2 border-current font-[family-name:var(--font-display)] font-bold"
              style={{ width: d.size, height: d.size, fontSize: d.size * 0.38 }}
            >
              {d.stamp}
            </span>
          )}
        </span>
      ))}
      {/* Fade the paper out at the bottom so content below sits on a clean surface. */}
      <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-paper" />
    </div>
  );
}
