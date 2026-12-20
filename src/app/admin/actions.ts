"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { setTenantPlan, setTenantStatus } from "@/server/services/platform-admin";
import { setUserActive } from "@/server/services/accounts";

const input = z.object({ tenantId: z.string().min(1).max(64), status: z.enum(["ACTIVE", "SUSPENDED"]) });

export async function setTenantStatusAction(formData: FormData) {
  const actor = await requirePlatformAdmin();
  const parsed = input.parse({ tenantId: formData.get("tenantId"), status: formData.get("status") });
  await setTenantStatus(db, actor, parsed.tenantId, parsed.status);
  revalidatePath("/admin", "layout");
}

const planInput = z.object({ tenantId: z.string().min(1).max(64), plan: z.enum(["TRIAL", "ACTIVE", "PAST_DUE", "CANCELLED"]) });

export async function setTenantPlanAction(formData: FormData) {
  const actor = await requirePlatformAdmin();
  const parsed = planInput.parse({ tenantId: formData.get("tenantId"), plan: formData.get("plan") });
  await setTenantPlan(db, actor, parsed.tenantId, parsed.plan);
  revalidatePath("/admin", "layout");
}

const userInput = z.object({ userId: z.string().min(1).max(64), active: z.enum(["true", "false"]) });

export async function setUserActiveAction(formData: FormData) {
  const actor = await requirePlatformAdmin();
  const parsed = userInput.parse({ userId: formData.get("userId"), active: formData.get("active") });
  await setUserActive(db, actor, parsed.userId, parsed.active === "true");
  revalidatePath("/admin");
}
