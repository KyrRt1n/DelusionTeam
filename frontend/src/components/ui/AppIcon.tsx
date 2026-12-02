import type { DemoProductIcon } from "../../features/mealPlan/types.js";

const paths = {
  "arrow-left": "M19 12H5m6-6-6 6 6 6",
  "arrow-right": "M5 12h14m-6-6 6 6-6 6",
  check: "m5 12 4 4L19 6",
  close: "m6 6 12 12M6 18 18 6",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  menu: "M4 6h16M4 12h16M4 18h16",
  plans: "M7 3h11a2 2 0 0 1 2 2v15a1 1 0 0 1-1.5.86L13 18l-5.5 2.86A1 1 0 0 1 6 20V5a2 2 0 0 1 1-2ZM10 8h6m-6 4h4",
  "create-plan": "M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9ZM12 11v7m-3-3.5h6",
  settings: "M9.02 4.79L10.26 2.15L13.74 2.15L14.98 4.79L14.98 4.79L17.74 3.81L20.19 6.26L19.21 9.02L19.21 9.02L21.85 10.26L21.85 13.74L19.21 14.98L19.21 14.98L20.19 17.74L17.74 20.19L14.98 19.21L14.98 19.21L13.74 21.85L10.26 21.85L9.02 19.21L9.02 19.21L6.26 20.19L3.81 17.74L4.79 14.98L4.79 14.98L2.15 13.74L2.15 10.26L4.79 9.02L4.79 9.02L3.81 6.26L6.26 3.81L9.02 4.79ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  user: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2",
  cart: "M3 8h18l-2 12H5L3 8Zm4 0 4-6m6 6-4-6M9 12v4m6-4v4",
  catalog: "M9 3h6m-5 0v6l-5.5 9A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-3L14 9V3M8 14h8m-6 3h.01M14 18h.01",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6",
  pin: "M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Zm-4 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 6v6l4 2",
  servings: "M2 3v6m3-6v6m3-6v6M2 7h6M5 9v12M17 3c-3 4-3 8 0 9h3V3Zm3 9v9",
  wallet: "M19 7V4a1 1 0 0 0-1.2-1L5 6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2H5m16 5h-5v5h5m-3-2.5h.01",
  receipt: "M5 3v18l3-2 4 2 4-2 3 2V3l-3 2-4-2-4 2-3-2ZM9 9h6m-6 4h6m-6 4h3",
  shield: "m12 3 8 3v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-3Zm-4 9 3 3 5-6",
  warning: "M10.3 3.8 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.8a2 2 0 0 0-3.4 0ZM12 9v4m0 4h.01",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 11v6m0-10h.01",
  blocked: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM6 6l12 12",
  offline: "M4 9a13 13 0 0 1 3-2m4-1a13 13 0 0 1 9 3M7 13a8 8 0 0 1 4-2m5 1 1 1M10 17a3 3 0 0 1 4 0m-2 3h.01M3 3l18 18",
  package: "m3 7 9-4 9 4-9 4-9-4Zm0 0v10l9 4 9-4V7M12 11v10M7.5 5 16 9",
  trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
  logout: "M9 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4m6-15 6 6-6 6M8 12h13",
  refresh: "M20 8a8 8 0 0 0-14-3L3 8m0-5v5h5M4 16a8 8 0 0 0 14 3l3-3m0 5v-5h-5",
  copy: "M9 9h11v11H9ZM5 15H4V4h11v1",
  share: "M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm12 7a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8.6 13.5l6.8 4M15.4 6.5l-6.8 4",
  printer: "M6 9V3h12v6M6 18H4v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7h-2M6 14h12v7H6Z",
  save: "M4 3h13l4 4v14H3V4a1 1 0 0 1 1-1ZM7 3v6h10V3M7 21v-8h10v8",
  cooking: "M4 11h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-6ZM2 11h20m-20 4h2m16 0h2M8 8c-2-2 2-3 0-5m4 5c-2-2 2-3 0-5m4 5c-2-2 2-3 0-5",
  peanut: "M11 4c-4-3-9 1-7 5 1 2 3 3 3 5-1 5 5 9 9 5 2-2 1-5-1-7-2-2 2-6-1-8-1-1-2-1-3 0ZM8 8l1 1m2 3 1 1m0 3 1 1",
  poultry: "M14 4a6 6 0 0 1 7 7c-1 4-5 6-8 4L8 20a2 2 0 1 1-3-3 2 2 0 1 1-2-3l6-5c-1-3 1-5 5-5Zm-4 6 4 4",
  grain: "M12 3v19m0-15c-4 0-6-2-6-5 4 0 6 2 6 5Zm0 5c-4 0-6-2-6-5 4 0 6 2 6 5Zm0 5c-4 0-6-2-6-5 4 0 6 2 6 5Zm0-7c4 0 6-2 6-5-4 0-6 2-6 5Zm0 5c4 0 6-2 6-5-4 0-6 2-6 5Z",
  vegetables: "M5 12c3-3 7-3 10 0L5 22C3 18 3 15 5 12Zm7-4V3m2 6 5-5m-4 7h6M6 15l2 1m-3 2 1 1",
  oil: "M9 3h6v4H9ZM9 7v3l-3 4v6a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-6l-3-4V7M6 15h12m-8 3h4",
  egg: "M20 14c0 5-3.5 8-8 8s-8-3-8-8S8 2 12 2s8 7 8 12ZM7 15c0 2 1 3.5 3 4",
  fish: "M4 12s3-6 8-6 8 6 8 6-3 6-8 6-8-6-8-6Zm0 0L1 8v8l3-4Zm12-2h.01M11 6l2-3m-2 15 2 3",
  greens: "M5 19C2 8 10 3 21 3c0 11-5 19-16 16ZM5 19 16 8m-4 4v-5m0 5h5",
  tomato: "M10 6c-6-2-9 4-7 10 2 5 6 7 9 5 3 2 7 0 9-5 2-6-1-12-7-10m-2 3V2m0 4-5-2m5 2 5-2m-5 2-3 3m3-3 3 3",
  spices: "M9 3h6v4H9ZM8 7h8l2 13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L8 7Zm2 5h.01m4 0h.01m-2 4h.01",
} as const satisfies Record<DemoProductIcon, string> & Record<string, string>;

export type AppIconName = keyof typeof paths;

/** Decorative icons inherit the label's color and stay out of accessible names. */
export function AppIcon({ name, size = 20, className = "" }: { name: AppIconName; size?: number; className?: string }) {
  return (
    <svg className={`app-icon ${className}`.trim()} data-icon={name} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={paths[name]} />
    </svg>
  );
}
