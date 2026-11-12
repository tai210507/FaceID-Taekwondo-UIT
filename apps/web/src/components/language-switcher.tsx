import { useTranslations } from "use-intl";

import { Segmented } from "@/components/segmented";
import { LOCALES, useLocale } from "@/lib/i18n";

export function LanguageSwitcher() {
  const { locale, setLocale } = useLocale();

  return (
    <div className="md:ml-auto">
      <Segmented
        label={useTranslations("general")("language")}
        options={LOCALES.map((id) => ({ id, label: id.toUpperCase() }))}
        value={locale}
        onChange={setLocale}
      />
    </div>
  );
}
