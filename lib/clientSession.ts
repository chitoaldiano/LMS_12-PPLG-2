import type { UserItem, UserRole } from "@/types/lms";

export async function verifyClientSession(expectedRole?: UserRole): Promise<UserItem | null> {
  try {
    const res = await fetch("/api/users/me", { cache: "no-store" });
    if (!res.ok) {
      localStorage.removeItem("lms_user");
      return null;
    }
    const result = await res.json();
    if (!result?.success || !result?.data) {
      localStorage.removeItem("lms_user");
      return null;
    }
    const user = result.data as UserItem;
    if (expectedRole && user.role !== expectedRole) {
      return null;
    }
    localStorage.setItem("lms_user", JSON.stringify(user));
    return user;
  } catch {
    // Fallback jika offline sementara namun localStorage masih ada
    try {
      const raw = localStorage.getItem("lms_user");
      if (!raw) return null;
      const parsed = JSON.parse(raw) as UserItem;
      if (expectedRole && parsed.role !== expectedRole) return null;
      return parsed;
    } catch {
      return null;
    }
  }
}

export async function logoutClient(): Promise<void> {
  try {
    await fetch("/api/users/logout", { method: "POST" });
  } catch {
    // Abaikan error jaringan saat logout
  } finally {
    localStorage.removeItem("lms_user");
  }
}
