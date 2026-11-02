/**
 * Patient portal sidebar navigation — mirrors **Proposed Navigation Structure**
 * in `Left menu.pdf` (sections 1–7).
 *
 * Section labels and items follow that doc; routes map to existing `/patient/*` pages.
 * Insurance stays as a practical extra under Care & Appointments (not in the PDF list).
 */

export const PATIENT_SIDEBAR_SCHEMA_VERSION = 1;

/** @typedef {'route' | 'open-chat' | 'visit-assistant'} PatientSidebarItemAction */

/**
 * @typedef {object} PatientSidebarItem
 * @property {string} id
 * @property {PatientSidebarItemAction} action
 * @property {string} [href] — when action === 'route'
 * @property {string} [label] — literal label (English)
 * @property {string} [labelKey] — i18n key via `t(labelKey)` when set
 * @property {string} [activePage] — single activePage token (patient shell)
 * @property {string[]} [activePages] — optional; if set, any match highlights the row
 * @property {string[]} [highlightPages] — optional; teal highlight (e.g. book flow)
 * @property {string} icon — logical icon id resolved in PatientSidebar
 * @property {string} [className] — extra classes on the nav button
 */

/**
 * @typedef {object} PatientSidebarSection
 * @property {string} id
 * @property {string} label
 * @property {PatientSidebarItem[]} items
 */

/** @type {PatientSidebarSection[]} */
export const PATIENT_SIDEBAR_SECTIONS = [
    {
        id: "home-communication",
        label: "Home & Communication",
        items: [
            {
                id: "open-chat",
                action: "open-chat",
                activePage: "chat",
                labelKey: "nav_open_chat",
                icon: "MessageCircle",
            },
            {
                id: "visit-assistant",
                action: "visit-assistant",
                activePage: "visit",
                labelKey: "nav_visit_assistant",
                icon: "Hospital",
            },
            {
                id: "chat-history",
                action: "route",
                href: "/patient/history",
                activePage: "history",
                label: "Chat history",
                icon: "History",
            },
            {
                id: "profile",
                action: "route",
                href: "/patient/profile",
                activePage: "profile",
                label: "My profile",
                icon: "Profile",
            },
        ],
    },
    {
        id: "care-appointments",
        label: "Care & Appointments",
        items: [
            {
                id: "appointments",
                action: "route",
                href: "/patient/appointments",
                activePages: ["appointments", "book-appointment"],
                highlightPages: ["book-appointment"],
                label: "Appointments",
                icon: "Calendar",
            },
            {
                id: "insurance",
                action: "route",
                href: "/patient/insurance",
                activePage: "insurance",
                labelKey: "nav_insurance",
                icon: "Shield",
            },
            {
                id: "find-specialist",
                action: "route",
                href: "/patient/specialists",
                activePages: ["specialists", "referrals"],
                label: "Find a specialist",
                icon: "SpecialistChat",
            },
            {
                id: "everyday-care",
                action: "route",
                href: "/patient/vaccinations",
                activePage: "vaccinations",
                label: "Everyday care",
                icon: "Syringe",
            },
        ],
    },
    {
        id: "wellness-mental-health",
        label: "Wellness & Mental Health",
        items: [
            {
                id: "mental-health",
                action: "route",
                href: "/patient/mental-health",
                activePages: ["mental-health", "mental-health-records"],
                label: "Mental health",
                icon: "Brain",
            },
            {
                id: "care-plans",
                action: "route",
                href: "/patient/care",
                activePage: "care",
                label: "Care plans",
                icon: "Plus",
            },
        ],
    },
    {
        id: "health-monitoring",
        label: "Health Monitoring",
        items: [
            {
                id: "health-monitor",
                action: "route",
                href: "/patient/monitor",
                activePage: "monitor",
                label: "Health monitor",
                icon: "Monitor",
            },
            {
                id: "chronic-care",
                action: "route",
                href: "/patient/chronic",
                activePage: "chronic",
                label: "Chronic care",
                icon: "HeartPulse",
            },
            {
                id: "medications",
                action: "route",
                href: "/patient/medications",
                activePage: "medications",
                label: "Medication manager",
                icon: "Pill",
            },
        ],
    },
    {
        id: "surgery-procedures",
        label: "Surgery & Procedures",
        items: [
            {
                id: "surgery-centre",
                action: "route",
                href: "/patient/surgery",
                activePages: ["surgery", "instructions"],
                label: "Surgery centre",
                icon: "Hospital",
            },
            {
                id: "recovery-rehab",
                action: "route",
                href: "/patient/recovery",
                activePage: "recovery",
                label: "Recovery & rehab",
                icon: "Recovery",
                className: "text-teal-600 font-medium",
            },
        ],
    },
    {
        id: "medical-history",
        label: "Medical History",
        items: [
            {
                id: "health-records",
                action: "route",
                href: "/patient/records",
                activePage: "records",
                label: "Health records",
                icon: "FileText",
            },
            {
                id: "terms-consent",
                action: "route",
                href: "/patient/consent",
                activePage: "consent",
                label: "Terms & consent",
                icon: "FileText",
            },
        ],
    },
    {
        id: "admin-professional",
        label: "Admin / Professional",
        items: [
            {
                id: "doctor-portal",
                action: "route",
                href: "/doctor/login",
                label: "Doctor portal",
                icon: "User",
            },
        ],
    },
];

export function patientSidebarItemMatchesActive(item, activePage) {
    if (!activePage) return false;
    const pages =
        item.activePages ?? (item.activePage != null ? [item.activePage] : []);
    return pages.includes(activePage);
}

export function patientSidebarItemHighlight(item, activePage) {
    if (!activePage || !item.highlightPages?.length) return false;
    return item.highlightPages.includes(activePage);
}
