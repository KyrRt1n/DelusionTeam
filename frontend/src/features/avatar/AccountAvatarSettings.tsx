import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ProfileIdentitySkeleton } from "../../components/ui/PageSkeleton.js";
import { currentUserKey, getCurrentUser, type AuthUser } from "../auth/authClient.js";
import AvatarPicker from "./AvatarPicker.js";
import { saveAvatar } from "./avatarClient.js";

export default function AccountAvatarSettings() {
  const client = useQueryClient();
  const user = useQuery({ queryKey: currentUserKey, queryFn: () => getCurrentUser(), retry: false });
  if (user.isPending) return <ProfileIdentitySkeleton />;
  if (user.isError) return <div className="secondary-card" role="alert">Не вдалося завантажити іконку. <button type="button" onClick={() => void user.refetch()}>Спробувати ще раз</button></div>;
  if (!user.data) return null;
  const account = user.data;
  return <AvatarPicker key={account.id} avatarId={account.avatarId ?? "avocado"} displayName={account.displayName} userId={account.id} onSave={async (avatarId) => {
    if (client.getQueryData<AuthUser | null>(currentUserKey)?.id !== account.id) throw new Error("Account changed");
    const saved = await saveAvatar(avatarId);
    await client.cancelQueries({ queryKey: currentUserKey });
    client.setQueryData<AuthUser | null>(currentUserKey, (current) => current?.id === account.id ? { ...current, avatarId: saved } : current);
  }} />;
}
