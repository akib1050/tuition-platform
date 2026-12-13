import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { LOCALE_COOKIE, THEME_COOKIE, parseLocale, parseTheme } from "./config";
import { makeT } from "./translate";

export const getLocale = cache(async () => parseLocale((await cookies()).get(LOCALE_COOKIE)?.value));
export const getTheme = cache(async () => parseTheme((await cookies()).get(THEME_COOKIE)?.value));
/** Translator for server components: `const t = await getT();` */
export const getT = cache(async () => makeT(await getLocale()));
