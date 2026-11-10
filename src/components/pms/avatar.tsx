/** Round profile picture with initials as fallback. */
export function PmsAvatar({
  name,
  email,
  url,
  size = "md",
}: {
  name?: string | null | undefined;
  email?: string | null | undefined;
  url?: string | null | undefined;
  size?: "md" | "lg" | "xl";
}) {
  const cls =
    size === "xl"
      ? "pms-avatar pms-avatar-xl"
      : size === "lg"
        ? "pms-avatar pms-avatar-lg"
        : "pms-avatar";
  if (url) {
    return <img src={url} alt="" className={`${cls} object-cover`} />;
  }
  return <span className={cls}>{initialsOf(name || email || "?")}</span>;
}

export function initialsOf(value: string): string {
  return value
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}
