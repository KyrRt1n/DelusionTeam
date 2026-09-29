type ApplianceName = "stove" | "oven" | "microwave" | "slow_cooker" | "air_fryer" | "kettle" | "blender" | "fridge";

export function ApplianceIcon({ name }: { name: ApplianceName }) {
  if (name === "stove" || name === "oven" || name === "microwave") {
    return <span className={`appliance-icon-frame appliance-icon-frame--${name}`} aria-hidden="true"><span className="appliance-glyph">{name === "stove" ? "♨" : name === "oven" ? "▣" : "▦"}</span></span>;
  }

  return (
    <span className={`appliance-icon-frame appliance-icon-frame--${name}`} aria-hidden="true">
      <svg className="appliance-icon" viewBox="0 0 28 28">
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
