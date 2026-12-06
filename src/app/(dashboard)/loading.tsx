export default function DashboardLoading() {
  return (
    <div className="space-y-6">
      <div className="h-10 w-64 animate-pulse rounded-xl bg-slate-200" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="h-28 animate-pulse rounded-2xl bg-slate-200/80"
          />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-2xl bg-slate-200/60" />
    </div>
  );
}
