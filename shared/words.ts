/**
 * The words people see. Everyday movement language: an "activity", done "just me" or "together".
 * Stored and internal names keep their first words (workout, individual, family, session).
 */

/** "1 activity", "4 activities" */
export const activities = (count: number): string => `${count} ${count === 1 ? "activity" : "activities"}`;

/** The label under a count of activities. */
export const activityLabel = (count: number): string => (count === 1 ? "Activity" : "Activities");

/** The label under a count of sessions done together: each counts once, however many joined in. */
export const sharedLabel = (count: number): string => (count === 1 ? "Shared activity" : "Shared activities");

/** One line under the family's figures, so the three numbers are never mistaken for each other. */
export const SHARED_COUNTING = "A shared activity counts for everyone who joined in.";
