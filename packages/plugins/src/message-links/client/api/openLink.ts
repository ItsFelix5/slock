import { handleLink } from "@slock/ui/linkClick";

// Opens an address the way clicking it in a message would.
export function openLink(href: string): boolean {
  const anchor = document.createElement("a");
  anchor.href = href;
  return handleLink(anchor);
}
