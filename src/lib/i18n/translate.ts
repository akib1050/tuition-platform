import type { Locale } from "./config";
import { bn } from "./bn";

export type Params = Record<string, string | number>;
export type TFunction = {
  (text: string, params?: Params): string;
  (text: string | undefined | null, params?: Params): string | undefined;
};

/**
 * The English text is the key: `t("Add student")`. Missing translations fall back to
 * English, so a new string never breaks the page. `{name}` placeholders are filled from
 * params in either language.
 */
export function makeT(locale: Locale): TFunction {
  return ((text: string | undefined | null, params?: Params) => {
    if (text === undefined || text === null) return undefined;
    let out = locale === "bn" ? (bn[text] ?? text) : text;
    if (params) for (const [k, v] of Object.entries(params)) out = out.split(`{${k}}`).join(String(v));
    return out;
  }) as TFunction;
}
