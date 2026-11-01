import { createContext, use, useEffect, useState, type ReactNode } from "react";
import { IntlProvider, useTranslations, type RichTranslationValues } from "use-intl";

import { CLUB_TIME_ZONE } from "@/lib/club-date";
import enGeneral from "@/messages/en/general.json";
import viGeneral from "@/messages/vi/general.json";

export const LOCALES = ["en", "vi"] as const;
export type Locale = (typeof LOCALES)[number];

/** The BCP 47 tag for dates and weekdays. en-GB keeps the day-first dates and 24-hour clock the club uses. */
export const DATE_LOCALE: Record<Locale, string> = { vi: "vi-VN", en: "en-GB" };

export const MESSAGES = {
  en: { general: enGeneral },
  vi: { general: viGeneral },
};

declare module "use-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: (typeof MESSAGES)["vi"];
  }
}

/** A dotted path into messages/<locale>/general.json. */
export type MessageKey = Parameters<ReturnType<typeof useTranslations<"general">>>[0];

/** For text that may be a message key or already final, such as a camera error or a form error. */
export const isMessageKey = (text: string): text is MessageKey =>
  typeof text
    .split(".")
    .reduce<unknown>(
      (node, part) => (node as Record<string, unknown> | undefined)?.[part],
      viGeneral
    ) === "string";

const STORAGE_KEY = "tku-face-id:locale";

const LocaleContext = createContext<{ locale: Locale; setLocale: (locale: Locale) => void }>({
  locale: "vi",
  setLocale: () => {},
});

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>(() =>
    localStorage.getItem(STORAGE_KEY) === "en" ? "en" : "vi"
  );
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, locale);
    document.documentElement.lang = locale;
  }, [locale]);
  return (
    <LocaleContext value={{ locale, setLocale }}>
      <IntlProvider locale={locale} messages={MESSAGES[locale]} timeZone={CLUB_TIME_ZONE}>
        {children}
      </IntlProvider>
    </LocaleContext>
  );
}

export const useLocale = () => use(LocaleContext);

/**
 * A message as an element, so call sites need no hook: `<T k="logout" />`,
 * `<T k="shell.unwritten" values={{ n: 3 }} />`. Strings for attributes come from `useTranslations("general")`.
 */
export function T({ k, values }: { k: MessageKey; values?: RichTranslationValues }) {
  return useTranslations("general").rich(k, values);
}
