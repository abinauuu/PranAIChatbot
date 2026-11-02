export default function RootLoading() {
  return (
    <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3 text-slate-500 text-sm">
      <div
        className="h-10 w-10 rounded-full border-2 border-teal-200 border-t-teal-600 animate-spin"
        aria-hidden
      />
      <p>Loading…</p>
    </div>
  );
}
