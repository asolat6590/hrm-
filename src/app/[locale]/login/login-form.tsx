"use client";

import { Building2, KeyRound, Loader2, UserRound } from "lucide-react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { LanguageSwitcher } from "@/components/language-switcher";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";

export function LoginForm() {
  const t = useTranslations("login");
  const tc = useTranslations("common");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const reduce = useReducedMotion();

  // Parallax tilt: the card follows the pointer slightly.
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rotateX = useSpring(useTransform(my, [-0.5, 0.5], [6, -6]), {
    stiffness: 150,
    damping: 18,
  });
  const rotateY = useSpring(useTransform(mx, [-0.5, 0.5], [-8, 8]), {
    stiffness: 150,
    damping: 18,
  });
  const glowX = useTransform(mx, [-0.5, 0.5], ["20%", "80%"]);
  const glowY = useTransform(my, [-0.5, 0.5], ["20%", "80%"]);
  const glow = useTransform(
    [glowX, glowY],
    ([x, y]) =>
      `radial-gradient(420px circle at ${x} ${y}, oklch(0.6 0.21 275 / 0.18), transparent 60%)`,
  );

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (reduce) return;
    const r = e.currentTarget.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width - 0.5);
    my.set((e.clientY - r.top) / r.height - 0.5);
  }

  // onSubmit (not a form action) so React doesn't clear the fields after a failed attempt.
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setError(null);
    startTransition(async () => {
      const { error } = await authClient.signIn.username({
        username: String(formData.get("username") ?? "")
          .trim()
          .toLowerCase(),
        password: String(formData.get("password") ?? ""),
      });
      if (error) {
        setError(error.status === 401 ? t("invalid") : t("failed"));
        return;
      }
      router.replace("/");
      router.refresh();
    });
  }

  return (
    <div
      className="w-full max-w-md [perspective:1200px]"
      onPointerMove={onPointerMove}
      onPointerLeave={() => {
        mx.set(0);
        my.set(0);
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
        style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
        className="glass relative overflow-hidden rounded-3xl p-8 shadow-2xl shadow-brand-600/10"
      >
        <motion.div
          aria-hidden
          className="pointer-events-none absolute -inset-px rounded-3xl opacity-60"
          style={{ background: glow }}
        />

        <div
          className="relative flex items-start justify-between gap-4"
          style={{ transform: "translateZ(40px)" }}
        >
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-2xl bg-gradient-to-br from-brand-400 to-brand-700 text-white shadow-lg shadow-brand-600/30">
              <Building2 className="size-5" />
            </span>
            <div>
              <p className="text-lg font-bold leading-tight">{tc("appName")}</p>
              <p className="text-xs text-muted">{tc("company")}</p>
            </div>
          </div>
          <LanguageSwitcher />
        </div>

        <div
          className="relative mt-8"
          style={{ transform: "translateZ(30px)" }}
        >
          <h1 className="text-2xl font-bold tracking-tight">{t("title")}</h1>
          <p className="mt-1 text-sm text-muted">{t("subtitle")}</p>
        </div>

        <form
          onSubmit={onSubmit}
          className="relative mt-6 space-y-4"
          style={{ transform: "translateZ(20px)" }}
        >
          <Field icon={<UserRound className="size-4" />} label={t("username")}>
            <input
              name="username"
              autoComplete="username"
              required
              autoCapitalize="none"
              spellCheck={false}
              className="field-input"
            />
          </Field>
          <Field icon={<KeyRound className="size-4" />} label={t("password")}>
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className="field-input"
            />
          </Field>

          <AnimatePresence>
            {error && (
              <motion.p
                role="alert"
                initial={{ opacity: 0, height: 0, x: 0 }}
                animate={{
                  opacity: 1,
                  height: "auto",
                  x: [0, -8, 8, -4, 4, 0],
                }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.4 }}
                className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400"
              >
                {error}
              </motion.p>
            )}
          </AnimatePresence>

          <motion.button
            type="submit"
            disabled={pending}
            whileHover={{ scale: 1.015 }}
            whileTap={{ scale: 0.98 }}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-brand-500 to-brand-700 px-4 py-3 font-semibold text-white shadow-lg shadow-brand-600/25 disabled:opacity-70"
          >
            {pending && <Loader2 className="size-4 animate-spin" />}
            {pending ? t("submitting") : t("submit")}
          </motion.button>
        </form>
      </motion.div>
    </div>
  );
}

function Field({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the input is passed in as children
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <span className="group relative flex items-center">
        <span className="pointer-events-none absolute left-3 text-muted transition-colors group-focus-within:text-brand-600">
          {icon}
        </span>
        {children}
      </span>
    </label>
  );
}
