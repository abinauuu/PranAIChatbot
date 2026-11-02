import { Suspense } from "react";
import AppointmentBookingClient from "../AppointmentBookingClient";

export default function BookAppointmentPage() {
    return (
        <Suspense
            fallback={
                <div className="min-h-[40vh] flex items-center justify-center text-slate-500 text-sm">
                    Loading booking…
                </div>
            }
        >
            <AppointmentBookingClient mode="book" sidebarActive="book-appointment" />
        </Suspense>
    );
}
