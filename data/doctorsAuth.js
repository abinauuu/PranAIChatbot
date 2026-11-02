/**
 * Legacy reference list. **`prisma/seed.mjs` now uses `data/patientDirectorySeed.mjs`.**
 * Runtime doctor login reads from the database (see POST /api/doctor/auth).
 */
export const doctorAuth = [
  {
    username: "drmehta",
    password: "cardio123",
    name: "Dr. R. Mehta",
    type: "Heart"
  },
  {
    username: "drpatil",
    password: "general123",
    name: "Dr. Patil",
    type: "General Physician"
  },
  {
    username: "drarjunnair",
    password: "psy123",
    name: "Dr. Arjun Nair",
    type: "Psychiatrist"
  },
  {
    username: "drmishra",
    password: "pedia123",
    name: "Dr. Mishra",
    type: "Pediatrician"
  },
];