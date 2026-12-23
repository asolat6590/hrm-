"use client";

import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

const LINKS = [
  { href: "/", key: "home", adminOnly: false },
  { href: "/requests", key: "requests", adminOnly: false },
  { href: "/clients", key: "clients", adminOnly: true },
  { href: "/office", key: "office", adminOnly: false },
  { href: "/map", key: "map", adminOnly: true },
  { href: "/reports", key: "reports", adminOnly: true },
  { href: "/employees", key: "employees", adminOnly: false },
] as const;

export function NavLinks({ isAdmin }: { isAdmin: boolean }) {
  const t = useTranslations("nav");
  const pathname = usePathname();

  return (
    <nav className="flex items-center gap-1 overflow-x-auto text-sm font-medium">
      {LINKS.filter((l) => isAdmin || !l.adminOnly).map(({ href, key }) => {
        const active =
          href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className="relative whitespace-nowrap rounded-full px-3 py-1.5 transition-colors hover:text-brand-600"
          >
            {active && (
              <motion.span
                layoutId="nav-pill"
                className="absolute inset-0 -z-10 rounded-full bg-brand-500/12"
                transition={{ type: "spring", stiffness: 400, damping: 32 }}
              />
            )}
            {t(key)}
          </Link>
        );
      })}
    </nav>
  );
}
