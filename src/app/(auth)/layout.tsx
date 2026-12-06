import { LanguageToggle } from "@/components/i18n/language-toggle";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="relative min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-100 via-slate-50 to-indigo-50/40 p-4 pt-16 sm:p-6">
      <div className="fixed right-4 top-4 z-30 sm:right-6 sm:top-6">
        <LanguageToggle variant="light" />
      </div>
      {children}
    </main>
  );
}
