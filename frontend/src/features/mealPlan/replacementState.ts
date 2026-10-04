import type { Alternative } from "./types.js";

type ReplacementState = {
  selectedId: Alternative["id"];
  appliedId: Alternative["id"] | null;
};

type ReplacementAction =
  | { type: "select"; id: Alternative["id"] }
  | { type: "apply" }
  | { type: "reset" };

export const initialReplacementState: ReplacementState = {
  selectedId: "turkey",
  appliedId: null,
};

export function replacementReducer(state: ReplacementState, action: ReplacementAction): ReplacementState {
  switch (action.type) {
    case "reset":
      return initialReplacementState;
    case "select":
      return { ...state, selectedId: action.id };
    case "apply":
      return { ...state, appliedId: state.selectedId };
  }
}
