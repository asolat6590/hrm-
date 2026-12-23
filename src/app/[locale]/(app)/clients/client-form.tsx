"use client";

import { Loader2, MapPin } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { Field } from "@/components/field";
import { MapView } from "@/components/map-view";
import { Link } from "@/i18n/navigation";
import { type ClientField, type ClientFormState, saveClient } from "./actions";

type Initial = {
  id?: string;
  name: string;
  phone: string;
  address: string;
  note: string;
  lat: number | null;
  lng: number | null;
};

export function ClientForm({ initial }: { initial: Initial }) {
  const t = useTranslations("clients");
  const tc = useTranslations("common");
  const [state, action, pending] = useActionState<ClientFormState, FormData>(
    saveClient,
    {},
  );
  const [point, setPoint] = useState(
    initial.lat !== null && initial.lng !== null
      ? { lat: initial.lat, lng: initial.lng }
      : null,
  );
  const v = (k: keyof Initial) => state.values?.[k] ?? String(initial[k] ?? "");
  const err = (k: ClientField) => {
    const e = state.errors?.[k];
    return e ? t(`errors.${e}`) : undefined;
  };

  return (
    <motion.form
      action={action}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass grid gap-6 rounded-3xl p-6 sm:p-8 lg:grid-cols-2"
      noValidate
    >
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="lat" value={point?.lat ?? ""} />
      <input type="hidden" name="lng" value={point?.lng ?? ""} />

      <div className="space-y-5">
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
        <Field label={t("fields.name")} error={err("name")}>
          <input
            name="name"
            defaultValue={v("name")}
            className="field-input !pl-3.5"
            key={`n-${v("name")}`}
          />
        </Field>
        <Field
          label={t("fields.phone")}
          hint={t("fields.phoneHint")}
          error={err("phone")}
        >
          <input
            name="phone"
            type="tel"
            defaultValue={v("phone")}
            className="field-input !pl-3.5"
            key={`p-${v("phone")}`}
          />
        </Field>
        <Field
          label={t("fields.address")}
          hint={t("fields.addressHint")}
          error={err("address")}
        >
          <input
            name="address"
            defaultValue={v("address")}
            className="field-input !pl-3.5"
            key={`a-${v("address")}`}
          />
        </Field>
        <Field label={t("fields.note")} error={err("note")}>
          <textarea
            name="note"
            rows={3}
            defaultValue={v("note")}
            className="field-input !pl-3.5"
            key={`no-${v("note")}`}
          />
        </Field>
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
            href="/clients"
            className="rounded-2xl px-4 py-2.5 text-sm font-medium text-muted hover:text-[var(--fg)]"
          >
            {tc("cancel")}
          </Link>
        </div>
      </div>

      <div>
        <p className="mb-1.5 text-sm font-medium">{t("fields.point")}</p>
        <MapView
          picker={{ value: point, onChange: setPoint }}
          className="h-80 lg:h-[26rem]"
        />
        <p
          className={`mt-2 flex items-center gap-1.5 text-xs ${err("point") && !point ? "text-red-600 dark:text-red-400" : "text-muted"}`}
          data-testid="point-status"
        >
          <MapPin className="size-3.5" />
          {point
            ? t("fields.pointChosen", {
                lat: point.lat.toFixed(5),
                lng: point.lng.toFixed(5),
              })
            : (err("point") ?? t("fields.pointHint"))}
        </p>
      </div>
    </motion.form>
  );
}
