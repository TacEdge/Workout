/** An invented family for development and tests. The real one is configured at deployment, never here. */
export const EXAMPLE = {
  slug: "example",
  name: "Family Fitness Challenge",
  startDate: "2027-01-02",
  endDate: "2027-01-14",
  timeZone: "Pacific/Auckland",
  participants: ["Aroha", "Ben", "Nana Jo", "Tess", "Max", "Poppy"],
  code: "7K4M-Q2XP-9HTR",
};

/** The same family on the development site, with dates that have already begun so everything can be tried. */
export const TRY_OUT = { ...EXAMPLE, slug: "try-out", startDate: "2026-12-27", endDate: "2027-01-08" };
