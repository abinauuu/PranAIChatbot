export default function PatientRegisterLoading() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-500 text-sm">
      <div className="flex flex-col items-center gap-3">
        <div
          className="h-10 w-10 rounded-full border-2 border-teal-200 border-t-teal-600 animate-spin"
          aria-hidden
        />
        <p>Loading registration…</p>
      </div>
    </div>
  );
}
