// Plans created in this browser tab. Any other plan is a saved snapshot whose prices and availability
// are those at the moment of saving (AC-US-5.7-01); a freshly created one was saved automatically (AC-US-5.6-01).

const createdInThisSession = new Set<string>();

export function rememberCreatedPlan(planId: string): void {
  createdInThisSession.add(planId);
}

export function isCreatedInThisSession(planId: string): boolean {
  return createdInThisSession.has(planId);
}

export function forgetCreatedPlan(planId: string): void {
  createdInThisSession.delete(planId);
}

export function forgetCreatedPlans(): void {
  createdInThisSession.clear();
}
