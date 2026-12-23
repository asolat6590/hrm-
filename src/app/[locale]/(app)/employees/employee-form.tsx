"use client";

import { Loader2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Link } from "@/i18n/navigation";
import { type FieldName, type FormState, saveEmployee } from "./actions";
import type { WorkplaceOption } from "./data";

type Initial = {
  id?: string;
  fullName: string;
  position: string;
  username: string;
  workplaceId: string;
};

export function EmployeeForm({
  initial,
  workplaces,
}: {
  initial: Initial;
  workplaces: WorkplaceOption[];
}) {
  const t = useTranslations("employees");
  const tc = useTranslations("common");
  const to = useTranslations("office");
  const [state, action, pending] = useActionState<FormState, FormData>(
    saveEmployee,
    {},
  );
  const isNew = !initial.id;
  const v = (k: keyof Initial) => state.values?.[k] ?? initial[k] ?? "";
  const err = (k: FieldName) => state.errors?.[k];

  return (
    <motion.form
      action={action}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass max-w-xl space-y-5 rounded-3xl p-6 sm:p-8"
      noValidate
    >
      {initial.id && <input type="hidden" name="id" value={initial.id} />}

      <AnimatePresence>
        {state.formError && (
          <motion.p
            role="alert"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400"
          >
            {t(`errors.${state.formError}`)}
          </motion.p>
        )}
      </AnimatePresence>

      <Field
        label={t("fields.fullName")}
        error={err("fullName") && t(`errors.${err("fullName")}`)}
      >
        <input
          name="fullName"
          defaultValue={v("fullName")}
          required
          className="field-input !pl-3.5"
          key={`fn-${v("fullName")}`}
        />
      </Field>
      <Field
        label={t("fields.position")}
        error={err("position") && t(`errors.${err("position")}`)}
      >
        <input
          name="position"
          defaultValue={v("position")}
          required
          className="field-input !pl-3.5"
          key={`po-${v("position")}`}
        />
      </Field>
      <Field
        label={t("fields.username")}
        hint={t("fields.usernameHint")}
        error={err("username") && t(`errors.${err("username")}`)}
      >
        <input
          name="username"
          defaultValue={v("username")}
          required
          autoCapitalize="none"
          spellCheck={false}
          autoComplete="off"
          className="field-input !pl-3.5 font-mono"
          key={`un-${v("username")}`}
        />
      </Field>
      <Field
        label={t("fields.password")}
        hint={
          isNew ? t("fields.passwordNewHint") : t("fields.passwordEditHint")
        }
        error={err("password") && t(`errors.${err("password")}`)}
      >
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          required={isNew}
          className="field-input !pl-3.5"
        />
      </Field>
      <Field
        label={t("fields.workplace")}
        error={err("workplaceId") && t(`errors.${err("workplaceId")}`)}
      >
        <select
          name="workplaceId"
          defaultValue={v("workplaceId")}
          className="field-input !pl-3.5"
          key={`wp-${v("workplaceId")}`}
        >
          <option value="">{t("fields.noWorkplace")}</option>
          {workplaces.map((w) => {
            const takenByOther = !!w.employeeId && w.employeeId !== initial.id;
            return (
              <option key={w.id} value={w.id} disabled={takenByOther}>
                {to("seat", { code: w.code })}
                {w.pcCode ? ` · ${w.pcCode}` : ""}
                {takenByOther ? ` — ${w.occupant}` : ""}
              </option>
            );
          })}
        </select>
      </Field>

      <div className="flex items-center gap-3 pt-2">
        <motion.button
          type="submit"
          disabled={pending}
          whileTap={{ scale: 0.97 }}
          className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-brand-500 to-brand-700 px-5 py-2.5 font-semibold text-white shadow-lg shadow-brand-600/25 disabled:opacity-70"
        >
          {pending && <Loader2 className="size-4 animate-spin" />}
          {pending ? tc("saving") : tc("save")}
        </motion.button>
        <Link
          href="/employees"
          className="rounded-2xl px-4 py-2.5 text-sm font-medium text-muted hover:text-[var(--fg)]"
        >
          {tc("cancel")}
        </Link>
      </div>
    </motion.form>
  );
}

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string | false;
  children: React.ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the input is passed in as children
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {error ? (
        <motion.span
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-1 block text-xs text-red-600 dark:text-red-400"
        >
          {error}
        </motion.span>
      ) : (
        hint && <span className="mt-1 block text-xs text-muted">{hint}</span>
      )}
    </label>
  );
}
