import { ScanFace, Settings, Users } from "lucide-react";

/** The app's pages, in the order the sidebar, bottom bar and command menu list them. */
export const NAV = [
  { to: "/", label: "attendance", icon: ScanFace },
  { to: "/members", label: "members", icon: Users },
  { to: "/settings", label: "settings", icon: Settings },
] as const;

export type NavPath = (typeof NAV)[number]["to"];
