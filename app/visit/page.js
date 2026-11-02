import { redirect } from "next/navigation";

/** Visit assistant (symptom triage) lives on /chat?triage=1 — keep /visit as a permanent redirect. */
export default function VisitAssistantRedirectPage() {
  redirect("/chat?triage=1");
}
