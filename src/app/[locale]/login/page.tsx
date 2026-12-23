import { setRequestLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getCurrent } from "@/lib/session";
import { LoginForm } from "./login-form";

export default async function LoginPage({
  params,
}: PageProps<"/[locale]/login">) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (await getCurrent()) redirect({ href: "/", locale });

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <LoginForm />
    </main>
  );
}
