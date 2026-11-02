import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PATIENT_DIRECTORY_SEED } from "../data/patientDirectorySeed.mjs";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is required for seeding.");
  process.exit(1);
}

const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  for (const d of PATIENT_DIRECTORY_SEED) {
    const passwordHash = await bcrypt.hash(d.password, 10);
    await prisma.doctor.upsert({
      where: { username: d.username },
      create: {
        username: d.username,
        passwordHash,
        name: d.name,
        type: d.type,
        active: true,
        specialtySlug: d.specialtySlug,
        hospital: d.hospital,
        location: d.location,
        experience: d.experience,
        specialization: d.specialization,
        latitude: d.latitude ?? null,
        longitude: d.longitude ?? null,
      },
      update: {
        passwordHash,
        name: d.name,
        type: d.type,
        specialtySlug: d.specialtySlug,
        hospital: d.hospital,
        location: d.location,
        experience: d.experience,
        specialization: d.specialization,
        latitude: d.latitude ?? null,
        longitude: d.longitude ?? null,
      },
    });
    console.log("Seeded doctor:", d.username);
  }
}

main()
  .then(() => prisma.$disconnect())
  .then(() => pool.end())
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
