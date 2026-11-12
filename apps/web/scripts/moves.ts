import type { Move } from "./move";

/** Every move of the client structure refactor, in order. Rows already applied are skipped. */
export const MOVES: readonly Move[] = [
  ["src/face", "src/lib/face"],
  ["src/components/attendance/camera-panel.tsx", "src/features/attendance/components/camera-panel.tsx"],
  ["src/components/attendance/roster.tsx", "src/features/attendance/components/roster.tsx"],
  ["src/components/attendance/summary.tsx", "src/features/attendance/components/summary.tsx"],
  ["src/components/attendance/use-auto-mark.tsx", "src/features/attendance/lib/use-auto-mark.tsx"],
  ["src/components/arrival-chart.tsx", "src/features/attendance/components/arrival-chart.tsx"],
  ["src/lib/arrivals.ts", "src/features/attendance/lib/arrivals.ts"],
  ["src/lib/__tests__/arrivals.test.ts", "src/features/attendance/lib/__tests__/arrivals.test.ts"],
  ["src/components/register-dialog.tsx", "src/features/members/components/register-dialog.tsx"],
  ["src/components/about-dialog.tsx", "src/features/updates/components/about-dialog.tsx"],
  ["src/components/shell/user-menu.tsx", "src/features/staff/components/staff-menu.tsx"],
  ["src/components/shell/sidebar.tsx", "src/components/app-shell/app-sidebar.tsx"],
  ["src/components/shell/top-bar.tsx", "src/components/app-shell/top-bar.tsx"],
  ["src/components/shell/bottom-nav.tsx", "src/components/app-shell/bottom-nav.tsx"],
  ["src/components/title-bar.tsx", "src/components/app-shell/title-bar.tsx"],
  ["src/components/shell/today-panel.tsx", "src/features/attendance/components/today-panel.tsx"],
];
