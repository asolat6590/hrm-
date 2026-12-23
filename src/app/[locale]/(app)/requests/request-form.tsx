"use client";

import { Loader2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Field } from "@/components/field";
import { Link } from "@/i18n/navigation";
import {
  createRequest,
  type RequestField,
  type RequestFormState,
} from "./actions";
import type { AssigneeOption } from "./data";

export function RequestForm({
  clients,
  employees,
  minDate,
  preselectClient,
}: {
  clients: { id: string; name: string }[];
  employees: AssigneeOption[];
  minDate: string;
  preselectClient?: string;
}) {
  const t = useTranslations("requests");
  const tc = useTranslations("common");
  const [state, action, pending] = useActionState<RequestFormState, FormData>(
    createRequest,
    {},
  );
  const v = (k: RequestField) =>
    state.values?.[k] ?? (k === "clientId" ? (preselectClient ?? "") : "");
  const err = (k: RequestField) => {
    const e = state.errors?.[k];
    return e ? t(`errors.${e}`) : undefined;
  };

  return (
    <motion.form
      action={action}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass max-w-xl space-y-5 rounded-3xl p-6 sm:p-8"
      noValidate
    >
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
      <Field label={t("fields.client")} error={err("clientId")}>
        <select
          name="clientId"
          defaultValue={v("clientId")}
          className="field-input !pl-3.5"
          key={`c-${v("clientId")}`}
        >
          <option value="" disabled>
            {t("fields.chooseClient")}
          </option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t("fields.description")} error={err("description")}>
        <textarea
          name="description"
          rows={4}
          defaultValue={v("description")}
          className="field-input !pl-3.5"
          key={`d-${v("description")}`}
        />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          label={t("fields.assignee")}
          hint={t("statusHint")}
          error={err("assigneeId")}
        >
          <select
            name="assigneeId"
            defaultValue={v("assigneeId")}
            className="field-input !pl-3.5"
            key={`a-${v("assigneeId")}`}
          >
            <option value="">{t("noAssignee")}</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.fullName}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("fields.dueDate")} error={err("dueDate")}>
          <input
            type="date"
            name="dueDate"
            min={minDate}
            defaultValue={v("dueDate")}
            className="field-input !pl-3.5"
            key={`du-${v("dueDate")}`}
          />
        </Field>
      </div>
      <div className="flex items-center gap-3 pt-2">
        <motion.button
          type="submit"
          disabled={pending}
          whileTap={{ scale: 0.97 }}
          className="btn-primary"
        >
          {pending && <Loader2 className="size-4 animate-spin" />}
          {pending ? tc("saving") : tc("save")}
        </motion.button>
        <Link
          href="/requests"
          className="rounded-2xl px-4 py-2.5 text-sm font-medium text-muted hover:text-[var(--fg)]"
        >
          {tc("cancel")}
        </Link>
      </div>
    </motion.form>
  );
}
