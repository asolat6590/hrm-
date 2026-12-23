"use client";

import { motion } from "motion/react";
import { useParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

export function LanguageSwitcher() {
  const locale = useLocale();
  const t = useTranslations("common");
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams();
  const [pending, startTransition] = useTransition();

  return (
    <fieldset
      className="glass relative flex rounded-full p-1 text-xs font-semibold"
      data-pending={pending || undefined}
    >
      <legend className="sr-only">{t("language")}</legend>
      {routing.locales.map((l) => (
        <button
          key={l}
          type="button"
          onClick={() =>
            startTransition(() =>
              // @ts-expect-error -- params match the current pathname
              router.replace({ pathname, params }, { locale: l }),
            )
          }
          className="relative z-10 rounded-full px-3 py-1 uppercase transition-colors data-[active=true]:text-white"
          data-active={l === locale}
          aria-pressed={l === locale}
        >
          {l === locale && (
            <motion.span
              layoutId="lang-pill"
              className="absolute inset-0 -z-10 rounded-full bg-brand-600"
              transition={{ type: "spring", stiffness: 500, damping: 35 }}
            />
          )}
          {l}
        </button>
      ))}
    </fieldset>
  );
}
