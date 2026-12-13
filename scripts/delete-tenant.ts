/**
 * Permanently delete a portal and all its data (operator tool, used on a verified owner request).
 *   npx tsx scripts/delete-tenant.ts <slug>            # dry run: shows what would be deleted
 *   npx tsx scripts/delete-tenant.ts <slug> --confirm  # deletes
 * Backups keep the data until they expire (see docs/runbooks/backup-restore.md).
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

async function main() {
  const [slug, flag] = process.argv.slice(2);
  if (!slug) throw new Error("Usage: npx tsx scripts/delete-tenant.ts <slug> [--confirm]");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  try {
    const t = await db.tenant.findUnique({
      where: { slug },
      select: { id: true, name: true, _count: { select: { memberships: true, studentProfiles: true, exams: true, attendanceRecords: true, examSubmissions: true } } },
    });
    if (!t) throw new Error(`No portal with slug "${slug}"`);
    console.log(`Portal: ${t.name} (/p/${slug})`, t._count);
    if (flag !== "--confirm") return console.log("Dry run. Re-run with --confirm to delete permanently.");
    await db.$transaction(async (tx) => {
      await tx.tenant.delete({ where: { id: t.id } }); // cascades to all tenant-owned rows
      await tx.auditLog.create({ data: { action: "tenant.deleted", entityType: "Tenant", entityId: t.id, metadata: { slug, name: t.name } } });
    });
    console.log("Deleted.");
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
