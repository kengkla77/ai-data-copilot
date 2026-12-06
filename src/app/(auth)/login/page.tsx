import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LoginCard } from "@/components/auth/login-card";
import { getCurrentUser } from "@/lib/auth/session";
import { getSingleSearchParam, type AsyncPageProps } from "@/types/next";

type LoginPageProps = AsyncPageProps<
  Record<string, never>,
  { callbackUrl?: string | string[]; error?: string | string[] }
>;

async function LoginContent({
  searchParams,
}: Pick<LoginPageProps, "searchParams">) {
  const [user, resolvedSearchParams] = await Promise.all([
    getCurrentUser(),
    searchParams,
  ]);

  if (user) {
    redirect("/");
  }

  const callbackUrl = getSingleSearchParam(resolvedSearchParams.callbackUrl);
  const error = getSingleSearchParam(resolvedSearchParams.error);

  return <LoginCard callbackUrl={callbackUrl} urlError={error} />;
}

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <Suspense
      fallback={
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
          Loading sign-in experience...
        </div>
      }
    >
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}
