/**
 * What each word means, one file per category, made ahead of time by
 * scripts/build_definitions.py. Only the category being played is downloaded.
 */
export type Definitions = Record<string, string>;

const FILES: Record<string, () => Promise<{ default: Definitions }>> = {
  animals: () => import("@/data/definitions/animals.json"),
  foods: () => import("@/data/definitions/foods.json"),
  countries: () => import("@/data/definitions/countries.json"),
  jobs: () => import("@/data/definitions/jobs.json"),
  mythical: () => import("@/data/definitions/mythical.json"),
  sports: () => import("@/data/definitions/sports.json"),
  instruments: () => import("@/data/definitions/instruments.json"),
  clothing: () => import("@/data/definitions/clothing.json"),
  body: () => import("@/data/definitions/body.json"),
  vehicles: () => import("@/data/definitions/vehicles.json"),
  plants: () => import("@/data/definitions/plants.json"),
  household: () => import("@/data/definitions/household.json"),
};

/**
 * Behavior: Downloads what every word in a category means. Only that category's file is loaded.
 * Exceptions: Rejects if there is no such category, or the file can't be downloaded.
 * Returns: Each main word in capitals, with its meaning.
 * Parameters:
 *   categoryId - the category's id, like "animals"
 */
export async function loadDefinitions(categoryId: string): Promise<Definitions> {
  const load = Object.hasOwn(FILES, categoryId) ? FILES[categoryId] : null;
  if (!load) throw new Error(`No definitions for ${categoryId}`);
  return (await load()).default;
}
