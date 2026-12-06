"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { clearSessionCookie, setSessionCookie } from "@/lib/auth/session";

const credentialsSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(1, "Password is required."),
  callbackUrl: z.string().optional(),
});

function sanitizeCallbackUrl(url?: string): string {
  if (!url || !url.startsWith("/") || url.startsWith("//")) {
    return "/";
  }
  return url;
}

export interface LoginFormState {
  error: string | null;
}

/**
 * 1-Click Demo Login for Recruiters / Guests (defaults to DEMO_USER,
 * optionally supports ADMIN demo login via FormData `role` field).
 */
export async function demoLoginAction(formData: FormData): Promise<void> {
  const requestedRole = formData.get("role");
  const callbackUrl = sanitizeCallbackUrl(
    typeof formData.get("callbackUrl") === "string"
      ? String(formData.get("callbackUrl"))
      : undefined
  );

  const targetRole = requestedRole === "ADMIN" ? Role.ADMIN : Role.DEMO_USER;
  const preferredEmail =
    targetRole === Role.ADMIN ? "admin@copilot.demo" : "demo@copilot.demo";

  const user =
    (await prisma.user.findFirst({
      where: { email: preferredEmail, isActive: true },
      select: { id: true, email: true, name: true, role: true },
    })) ??
    (await prisma.user.findFirst({
      where: { role: targetRole, isActive: true },
      select: { id: true, email: true, name: true, role: true },
    }));

  if (!user) {
    redirect("/login?error=demo_user_not_seeded");
  }

  await setSessionCookie(user);
  redirect(callbackUrl);
}

/**
 * Standard email + password sign-in against Prisma `users`.
 */
export async function credentialsLoginAction(
  _prevState: LoginFormState,
  formData: FormData
): Promise<LoginFormState> {
  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    callbackUrl:
      typeof formData.get("callbackUrl") === "string"
        ? String(formData.get("callbackUrl"))
        : undefined,
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid credentials.",
    };
  }

  const { email, password, callbackUrl } = parsed.data;

  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase() },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      passwordHash: true,
      isActive: true,
    },
  });

  if (!user || !user.isActive) {
    return { error: "Invalid email or password." };
  }

  const passwordValid = await bcrypt.compare(password, user.passwordHash);
  if (!passwordValid) {
    return { error: "Invalid email or password." };
  }

  await setSessionCookie({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  });

  redirect(sanitizeCallbackUrl(callbackUrl));
}

export async function logoutAction(): Promise<void> {
  await clearSessionCookie();
  redirect("/login");
}
