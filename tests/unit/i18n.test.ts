import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { bn } from "@/lib/i18n/bn";
import { makeT } from "@/lib/i18n/translate";

// Pages that intentionally stay in English: legal text (needs a lawyer's translation)
// and the platform-admin area (used only by the TuitionHub team).
const ENGLISH_ONLY = [/src\/app\/admin\//, /src\/app\/(terms|privacy|support)\//, /legal-page\.tsx$/];

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    // Forward slashes on every OS, so the ENGLISH_ONLY patterns also match on Windows.
    const p = path.join(dir, e.name).replaceAll(path.sep, "/");
    return e.isDirectory() ? sourceFiles(p) : p.endsWith(".tsx") ? [p] : [];
  });
}

describe("i18n", () => {
  it("translates text and fills placeholders", () => {
    const t = makeT("bn");
    expect(t("Students")).toBe("শিক্ষার্থী");
    expect(t("{n} students", { n: 12 })).toBe("12 জন শিক্ষার্থী");
    expect(t("Something we never translated")).toBe("Something we never translated");
    expect(makeT("en")("{n} students", { n: 1 })).toBe("1 students");
    expect(t(undefined)).toBeUndefined();
  });

  it("has a Bangla translation for every literal t(\"…\") in the UI", () => {
    const missing: string[] = [];
    for (const file of [...sourceFiles("src/app"), ...sourceFiles("src/components")]) {
      if (ENGLISH_ONLY.some((re) => re.test(file))) continue;
      const src = fs.readFileSync(file, "utf8");
      for (const m of src.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)) {
        const key = JSON.parse(`"${m[1]}"`) as string;
        if (/[A-Za-z]{2,}/.test(key) && !(key in bn)) missing.push(`${file}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("keeps placeholders intact in translations", () => {
    for (const [en, tr] of Object.entries(bn)) {
      const want = (en.match(/\{\w+\}/g) ?? []).sort();
      const got = (tr.match(/\{\w+\}/g) ?? []).sort();
      expect(got, en).toEqual(want);
    }
  });
});
