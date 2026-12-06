import { en } from "./en";
import { th } from "./th";
import { DEFAULT_LOCALE, type Dictionary, type Locale } from "./types";

export const dictionaries: Record<Locale, Dictionary> = {
  en,
  th,
};

export function isLocale(value: unknown): value is Locale {
  return value === "th" || value === "en";
}

export function getDictionary(locale: Locale = DEFAULT_LOCALE): Dictionary {
  return dictionaries[locale] ?? dictionaries[DEFAULT_LOCALE];
}

export {
  DEFAULT_LOCALE,
  LOCALE_COOKIE_NAME,
  LOCALE_STORAGE_KEY,
  type Dictionary,
  type Locale,
} from "./types";
