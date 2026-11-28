export function fromOldBoxPath(path: string): string {
  const rest = path.split("/").filter(Boolean).slice(1).join("/");
  if (rest === "") return "/system";
  if (rest === "system") return "/system/updates";
  return `/system/${rest}`;
}
