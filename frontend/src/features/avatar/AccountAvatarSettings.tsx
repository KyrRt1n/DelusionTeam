import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppIcon } from "../../components/ui/AppIcon.js";
import { Button } from "../../components/ui/Button.js";
import { ProfileIdentitySkeleton } from "../../components/ui/PageSkeleton.js";
import { currentUserKey, getCurrentUser, type AuthUser } from "../auth/authClient.js";
import AvatarPicker from "./AvatarPicker.js";
import { saveAvatar } from "./avatarClient.js";

export default function AccountAvatarSettings() {
  const client = useQueryClient();
  const user = useQuery({ queryKey: currentUserKey, queryFn: () => getCurrentUser(), retry: false });
  if (user.isPending) return <ProfileIdentitySkeleton />;
  if (user.isError) return (
    <div className="secondary-card account-avatar-error" role="alert">
      <span>Не вдалося завантажити іконку профілю.</span>
      <Button variant="text" className="is-block" onClick={() => void user.refetch()}><AppIcon name="refresh" size={16} /> Спробувати ще раз</Button>
    </div>
  );
  if (!user.data) return null;
  const account = user.data;
  return <AvatarPicker key={account.id} avatarId={account.avatarId ?? "avocado"} displayName={account.displayName} onSave={async (avatarId) => {
    if (client.getQueryData<AuthUser | null>(currentUserKey)?.id !== account.id) throw new Error("Account changed");
    const saved = await saveAvatar(avatarId);
    await client.cancelQueries({ queryKey: currentUserKey });
    client.setQueryData<AuthUser | null>(currentUserKey, (current) => current?.id === account.id ? { ...current, avatarId: saved } : current);
  }} />;
}
