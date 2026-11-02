"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function HomePage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/chat");
  }, [router]);
  return (
    <div className="page-wrapper flex min-h-[40vh] items-center justify-center text-slate-500 text-sm">
      Redirecting…
    </div>
  );
}
