/** Default slot labels when EHR is off (legacy shape for any client expecting `slots`). */
export const DEFAULT_DOCTOR_SLOTS = [
  '09:00 AM',
  '10:00 AM',
  '11:30 AM',
  '02:00 PM',
  '04:00 PM',
];

/**
 * @param {import('@prisma/client').Doctor} d
 */
export function mapDoctorToPublic(d) {
  return {
    id: d.id,
    name: d.name,
    hospital: d.hospital || null,
    location: d.location || null,
    experience: d.experience || null,
    specialization: d.specialization || d.type || null,
    specialtySlug: d.specialtySlug || null,
    latitude: d.latitude != null ? d.latitude : null,
    longitude: d.longitude != null ? d.longitude : null,
    slots: DEFAULT_DOCTOR_SLOTS,
  };
}
