import "dotenv/config";
import { execSync } from "node:child_process";

/** Point everything at the TEST database and apply migrations before any test runs. */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL is not set (see .env.example)");
  if (url === process.env.DATABASE_URL) throw new Error("TEST_DATABASE_URL must differ from DATABASE_URL");
  process.env.DATABASE_URL = url;
  if (process.env.SKIP_TEST_DB_MIGRATE !== "1") {
    execSync("npx prisma migrate deploy", { stdio: "inherit", env: { ...process.env, DATABASE_URL: url } });
  }
}
