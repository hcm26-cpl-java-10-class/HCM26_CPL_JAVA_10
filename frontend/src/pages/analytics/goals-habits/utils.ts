/**
 * Format total minutes into "Xh Ym" (e.g., 2550 -> "42h 30m").
 */
export const formatMinutesToHoursMinutes = (totalMinutes: number): string => {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return `${hours}h ${String(mins).padStart(2, "0")}m`;
};

/**
 * Format decimal hours into "Xh Ym" (e.g., 3.5 -> "3h 30m").
 */
export const formatHoursToHoursMinutes = (hoursValue: number): string => {
  return formatMinutesToHoursMinutes(Math.round(hoursValue * 60));
};
