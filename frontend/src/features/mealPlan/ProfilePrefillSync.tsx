import { useEffect } from "react";

import { usePreferences } from "../preferences/usePreferences.js";
import { useMealPlan } from "./MealPlanProvider.js";
import { profileToFormFields } from "./planRequest.js";

/**
 * Starts the planning wizard from the user's saved settings instead of fixed demo values. Creating a plan
 * saves the wizard answers back to the profile (POST /api/meal-plans reads only the profile), so without
 * this the demo defaults silently overwrote what the user had set in Settings.
 */
export default function ProfilePrefillSync() {
  const { applyProfile, prefillEpoch } = useMealPlan();
  const preferences = usePreferences();
  const profile = preferences.data?.status === "ready" ? preferences.data.profile : null;
  useEffect(() => {
    if (profile) applyProfile(profileToFormFields(profile), profile.updatedAt);
  }, [profile, applyProfile, prefillEpoch]);
  return null;
}
