import { Atom, BookOpen, Calculator, FlaskConical, Globe2, Lightbulb, Microscope, PenLine, Ruler, Sigma, Triangle, type LucideIcon } from "lucide-react";

/**
 * Background for every page inside a portal: faint exercise-book rules plus margin
 * notes that change subject every few seconds — maths, then physics, then chemistry,
 * then language — the way a student's notebook moves through the day's lessons.
 *
 * Fixed behind the content and kept to the side gutters, so cards stay readable.
 * Decorative only (aria-hidden). With reduced motion, the first subject shows still.
 */
type Note = { Icon?: LucideIcon; text?: string; top: string; side: "l" | "r"; x: string; size: number; r: number };

const SUBJECTS: Note[][] = [
  // Maths
  [
    { text: "a²+b²=c²", top: "18%", side: "l", x: "1.6%", size: 18, r: -6 },
    { Icon: Triangle, top: "52%", side: "l", x: "1.6%", size: 36, r: 10 },
    { text: "π", top: "30%", side: "r", x: "1.6%", size: 18, r: 5 },
    { Icon: Calculator, top: "70%", side: "r", x: "1.6%", size: 36, r: -8 },
  ],
  // Physics
  [
    { text: "F=ma", top: "22%", side: "r", x: "1.6%", size: 18, r: 6 },
    { Icon: Atom, top: "58%", side: "r", x: "1.6%", size: 36, r: 0 },
    { text: "E=mc²", top: "36%", side: "l", x: "1.6%", size: 18, r: -5 },
    { Icon: Ruler, top: "74%", side: "l", x: "1.6%", size: 36, r: 28 },
  ],
  // Chemistry & biology
  [
    { text: "H₂O", top: "20%", side: "l", x: "1.6%", size: 17, r: -4 },
    { Icon: FlaskConical, top: "48%", side: "l", x: "1.6%", size: 36, r: -10 },
    { Icon: Microscope, top: "26%", side: "r", x: "1.6%", size: 36, r: 6 },
    { text: "NaCl", top: "66%", side: "r", x: "1.6%", size: 18, r: 8 },
  ],
  // Language & general knowledge
  [
    { text: "অ আ ক খ", top: "24%", side: "r", x: "1.6%", size: 18, r: 4 },
    { Icon: BookOpen, top: "54%", side: "r", x: "1.6%", size: 36, r: -6 },
    { text: "ABC", top: "32%", side: "l", x: "1.6%", size: 18, r: -8 },
    { Icon: Globe2, top: "68%", side: "l", x: "1.6%", size: 36, r: 0 },
  ],
];

// Always-on, very faint companions so the gutters are never completely empty.
const CONSTANT: Note[] = [
  { Icon: PenLine, top: "86%", side: "l", x: "1.6%", size: 34, r: -20 },
  { Icon: Lightbulb, top: "10%", side: "r", x: "1.6%", size: 32, r: 10 },
  { Icon: Sigma, top: "88%", side: "r", x: "1.6%", size: 30, r: -6 },
];

const CYCLE = 40; // seconds for all four subjects; each is on screen ~10s

function NoteMark({ n }: { n: Note }) {
  return n.Icon ? (
    <n.Icon size={n.size} strokeWidth={1.25} />
  ) : (
    <span className="whitespace-nowrap font-[family-name:var(--font-display)] font-semibold italic" style={{ fontSize: n.size }}>
      {n.text}
    </span>
  );
}

export function PortalBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-ruled-faint">
      {SUBJECTS.map((notes, g) =>
        notes.map((n, i) => (
          <span
            key={`${g}-${i}`}
            className={`study-note absolute hidden text-brand-ink min-[1360px]:block ${g === 0 ? "study-note-first" : ""}`}
            style={{
              top: n.top,
              [n.side === "l" ? "left" : "right"]: n.x,
              ["--r" as string]: `${n.r}deg`,
              ["--t" as string]: `${CYCLE}s`,
              // Subjects take turns; notes within a subject arrive a beat apart.
              ["--d" as string]: `${g * (CYCLE / SUBJECTS.length) - 2 + i * 0.35}s`,
            }}
          >
            <NoteMark n={n} />
          </span>
        )),
      )}
      {CONSTANT.map((n, i) => (
        <span
          key={`c-${i}`}
          className="doodle absolute hidden text-brand-600/[0.09] min-[1360px]:block"
          style={{
            top: n.top,
            [n.side === "l" ? "left" : "right"]: n.x,
            ["--r" as string]: `${n.r}deg`, ["--t" as string]: `${18 + i * 3}s`, ["--d" as string]: `${-i * 4}s`,
            ["--dx" as string]: "8px", ["--dy" as string]: "-10px",
          }}
        >
          <NoteMark n={n} />
        </span>
      ))}
    </div>
  );
}
