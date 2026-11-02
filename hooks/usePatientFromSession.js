"use client";

import { useSession } from "next-auth/react";
import { useMemo } from "react";

/** Shape expected by PatientSidebar and patientId APIs */
export function usePatientFromSession() {
  const { data: session, status } = useSession();
  const patient = useMemo(() => {
    if (!session?.user?.id) return null;
    const u = session.user;
    return {
      id: u.id,
      name: u.name || u.email || "Patient",
      email: u.email ?? null,
      mobile: u.mobile ?? null,
      age: u.age ?? null,
    };
  }, [session]);
  return { patient, status };
}
