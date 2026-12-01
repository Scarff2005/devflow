import { classNames, avatarColors, initials } from "../../lib/format";
import type { UserRef } from "../../types/api";

type Size = "xs" | "sm" | "md" | "lg";

export function Avatar({
  user,
  name,
  size = "md",
  className,
  title,
}: {
  user?: Pick<UserRef, "displayName"> | null;
  name?: string;
  size?: Size;
  className?: string;
  title?: string;
}) {
  const displayName = user?.displayName ?? name ?? "";
  const colors = avatarColors(displayName);
  return (
    <span
      className={classNames("avatar", `avatar--${size}`, className)}
      style={{ background: colors.background, color: colors.color }}
      title={title ?? (displayName || "Unassigned")}
      aria-label={displayName || "Unassigned"}
    >
      {displayName ? initials(displayName) : "—"}
    </span>
  );
}

export function AvatarStack({
  users,
  max = 4,
  size = "sm",
}: {
  users: Array<Pick<UserRef, "id" | "displayName">>;
  max?: number;
  size?: Size;
}) {
  const shown = users.slice(0, max);
  const rest = users.length - shown.length;
  return (
    <span className="avatar-stack">
      {shown.map((user) => (
        <Avatar key={user.id} user={user} size={size} className="avatar--stacked" />
      ))}
      {rest > 0 ? (
        <span className={classNames("avatar", `avatar--${size}`, "avatar--more")}>+{rest}</span>
      ) : null}
    </span>
  );
}
