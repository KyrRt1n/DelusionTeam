// GET /api/branches?query= — store branches for the store-selection step. The catalog marker travels in the
// x-catalog-provider / x-catalog-demo headers; the body is validated structurally before it is rendered.

export type DeliveryType = "pickup" | "courier" | "express";
export type Branch = { branchId: string; displayName: string; cityOrDistrict: string; deliveryTypes: DeliveryType[] };
export type BranchList = { branches: Branch[]; provider: "mock" | "silpo" | null; isDemoData: boolean };

type Request = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export class BranchesHttpError extends Error {
  constructor(readonly status: number, readonly code: string | null) {
    super(`Unable to load branches (${status}${code ? ` ${code}` : ""})`);
  }
}

const DELIVERY: readonly string[] = ["pickup", "courier", "express"];
export const MAX_BRANCH_QUERY_LENGTH = 100;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export function isBranch(value: unknown): value is Branch {
  return isRecord(value)
    && typeof value["branchId"] === "string" && value["branchId"].length > 0
    && typeof value["displayName"] === "string" && value["displayName"].length > 0
    && typeof value["cityOrDistrict"] === "string"
    && Array.isArray(value["deliveryTypes"]) && value["deliveryTypes"].every((item: unknown) => typeof item === "string" && DELIVERY.includes(item));
}

async function errorCode(response: Response): Promise<string | null> {
  try {
    const body: unknown = await response.json();
    return isRecord(body) && isRecord(body["error"]) && typeof body["error"]["code"] === "string" ? body["error"]["code"] : null;
  } catch {
    return null;
  }
}

export async function listBranches(query: string, request: Request = fetch): Promise<BranchList> {
  const text = query.trim().slice(0, MAX_BRANCH_QUERY_LENGTH);
  const url = text ? `/api/branches?query=${encodeURIComponent(text)}` : "/api/branches";
  const response = await request(url, { credentials: "include" });
  if (!response.ok) throw new BranchesHttpError(response.status, await errorCode(response));
  const body: unknown = await response.json();
  if (!Array.isArray(body) || !body.every(isBranch)) throw new Error("Invalid branches response");
  const provider = response.headers.get("x-catalog-provider");
  return {
    branches: body,
    provider: provider === "mock" || provider === "silpo" ? provider : null,
    // Anything but an explicit "false" is treated as demo data, so real-looking prices are never over-claimed.
    isDemoData: response.headers.get("x-catalog-demo") !== "false",
  };
}

export const deliveryLabel: Record<DeliveryType, string> = { pickup: "Самовивіз", courier: "Кур'єр", express: "Експрес-доставка" };

/** "Голосіївський район · Самовивіз, Кур'єр" — the secondary line of a branch card. */
export function describeBranch(branch: Branch): string {
  return [branch.cityOrDistrict, branch.deliveryTypes.map((type) => deliveryLabel[type]).join(", ")].filter(Boolean).join(" · ");
}
