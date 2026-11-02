/**
 * Manual specialty picker on `/patient/appointments/book`.
 * Slugs match `Doctor.specialtySlug` and GET `/api/doctors?type=`.
 */
export const BOOKING_SPECIALTY_OPTIONS = [
  { slug: "general-physician", label: "General physician / family medicine" },
  { slug: "cardiologist", label: "Cardiology" },
  { slug: "dermatologist", label: "Dermatology" },
  { slug: "neurologist", label: "Neurology" },
  { slug: "orthopedic", label: "Orthopedics" },
  { slug: "gynecologist", label: "Gynecology" },
  { slug: "psychiatrist", label: "Psychiatry" },
  { slug: "pediatrician", label: "Pediatrics" },
  { slug: "pulmonologist", label: "Pulmonology / respiratory" },
];
