import { useBrowserStorage } from "@/lib/browser-state";

export function useDeletePermission() {
  const [userEmail] = useBrowserStorage("userEmail");
  const [userRole] = useBrowserStorage("userRole", "user");
  // Preserve the existing pilot UI rule. Server endpoints enforce authorization.
  return { userEmail, userRole, canDelete: !!userEmail };
}
