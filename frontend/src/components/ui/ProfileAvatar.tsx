import { avatars, type AvatarId } from "../../features/avatar/avatars.js";

export function ProfileAvatar({ id, size = 40 }: { id: AvatarId; size?: number }) {
  const avatar = avatars.find((candidate) => candidate.id === id) ?? avatars[0];
  return (
    <svg className="account-avatar" data-avatar={avatar.id} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <circle cx="24" cy="24" r="24" fill={avatar.background} />
      <g stroke="#284737" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">
        <path d={avatar.body} fill={avatar.fill} />
        <path d={avatar.detail} fill="none" />
        {id === "avocado" && <ellipse cx="24" cy="34" rx="4.5" ry="3.5" fill="#bba17e" />}
        <path d={`M21 ${avatar.faceY + 5}q3 3 6 0`} fill="none" />
      </g>
      <g fill="#284737">
        <ellipse cx="20.5" cy={avatar.faceY} rx="1.1" ry="1.4" />
        <ellipse cx="27.5" cy={avatar.faceY} rx="1.1" ry="1.4" />
      </g>
    </svg>
  );
}
