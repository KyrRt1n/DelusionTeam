type ApplianceName = "stove" | "oven" | "microwave" | "slow_cooker" | "air_fryer" | "kettle" | "blender" | "fridge";

export function ApplianceIcon({ name }: { name: ApplianceName }) {
  return (
    <span className={`appliance-icon-frame appliance-icon-frame--${name}`} aria-hidden="true">
      <svg className="appliance-icon" viewBox="0 0 28 28" focusable="false">
        {name === "stove" && <>
          <rect x="3" y="3" width="22" height="22" rx="3" />
          <circle cx="9" cy="9" r="3" /><circle cx="19" cy="9" r="2" />
          <circle cx="9" cy="19" r="2" /><circle cx="19" cy="19" r="3" />
        </>}
        {name === "oven" && <>
          <rect x="4" y="3" width="20" height="22" rx="2" />
          <path d="M4 9h20M8 6h.01M12 6h.01M18 6h2" />
          <rect x="8" y="12" width="12" height="9" rx="1" /><path d="M10 15h8" />
        </>}
        {name === "microwave" && <>
          <rect x="2" y="6" width="24" height="16" rx="3" />
          <rect x="5" y="9" width="13" height="10" rx="1.5" />
          <path d="M21 10h2M21 14h2M22 18h.01M6 22v2m16-2v2M8 14c1-2 2 2 3 0s2 2 3 0" />
        </>}
        {name === "slow_cooker" && <>
          <path d="M5 9h18v9a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V9Z" />
          <path d="M4 9h20M8 5h12l1 4H7l1-4ZM9 21v2m10-2v2" />
        </>}
        {name === "air_fryer" && <>
          <rect x="5" y="7" width="18" height="15" rx="3" />
          <path d="M9 7V4h10v3M9 12h10M10 16h8" />
        </>}
        {name === "kettle" && <>
          <path d="M7 10h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5v-6Z" />
          <path d="M18 11h3l2 2-3 4h-2M9 8h7M11 6h4" />
        </>}
        {name === "blender" && <>
          <path d="M8 4h12l-1 9a5 5 0 0 1-5 4h0a5 5 0 0 1-5-4L8 4Z" />
          <path d="M14 17v3M10 23h8M9 20h10" />
        </>}
        {name === "fridge" && <>
          <rect x="7" y="3" width="14" height="22" rx="2" />
          <path d="M7 12h14M17 7v2m0 5v2" />
        </>}
      </svg>
    </span>
  );
}
