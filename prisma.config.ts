import "dotenv/config";
import { defineConfig } from "prisma/config";

// `prisma generate` (run automatically after `npm install`) doesn't connect to a database,
// so it must work before .env exists. Commands that DO connect (migrate, db seed, studio)
// fail with a clear message if DATABASE_URL is missing.
const url = process.env.DATABASE_URL;
const needsDatabase = !process.argv.some((a) => a === "generate" || a === "validate" || a === "format");
if (!url && needsDatabase) {
  throw new Error("DATABASE_URL is not set. Copy .env.example to .env first (see README).");
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: url ?? "postgresql://placeholder:placeholder@localhost:5432/placeholder",
  },
});
