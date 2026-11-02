"use client";

import dynamic from "next/dynamic";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";

const MedbotChatShell = dynamic(() => import("@/components/MedbotChatShell"), {
  ssr: false,
  loading: () => (
    <div className="page-wrapper with-sidebar flex min-h-[50vh] items-center justify-center text-slate-500">
      Loading chat…
    </div>
  ),
});

const CareAgentShell = dynamic(() => import("@/components/CareAgentShell"), {
  ssr: false,
  loading: () => (
    <div className="page-wrapper with-sidebar flex min-h-[50vh] items-center justify-center text-slate-500">
      Loading chat…
    </div>
  ),
});

function ChatPageInner() {
  const searchParams = useSearchParams();
  const continueChatId = searchParams.get("continueChat");
  const casualMedbot = searchParams.get("casual") === "1";
  const triageVisit = searchParams.get("triage") === "1";
  if (continueChatId || casualMedbot) {
    return <MedbotChatShell chatVariant="casual" activeSidebarPage="chat" />;
  }
  if (triageVisit) {
    return <MedbotChatShell chatVariant="triage" activeSidebarPage="visit" />;
  }
  return <CareAgentShell />;
}

export default function ChatPage() {
  return (
    <Suspense
      fallback={
        <div className="page-wrapper with-sidebar flex min-h-[50vh] items-center justify-center text-slate-500">
          Loading chat…
        </div>
      }
    >
      <ChatPageInner />
    </Suspense>
  );
}
