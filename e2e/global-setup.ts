import { execSync } from "node:child_process";
import { pool, resetE2eDb } from "./fixtures";

export default async function globalSetup() {
  const url = process.env.E2E_DATABASE_URL!;
  if (url === process.env.DATABASE_URL) throw new Error("E2E_DATABASE_URL must not be your development database");
  if (process.env.E2E_SKIP_MIGRATE !== "1") {
    execSync("npx prisma migrate deploy", { stdio: "inherit", env: { ...process.env, DATABASE_URL: url } });
  }
  await resetE2eDb();
  await pool.end();
}
