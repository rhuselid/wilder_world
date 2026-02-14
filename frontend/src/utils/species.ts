import type { Species } from "../types";

/** Short description of conditions a species needs to survive (habitat, tiles, food). */
export function getSpeciesSurvivalSnippet(species: Species): string {
  const parts: string[] = [];
  if (species.required_biomes?.length) {
    const biomes = species.required_biomes
      .map((b) => b.replace(/_/g, " "))
      .join(", ");
    parts.push(`Needs ${biomes}`);
  }
  parts.push(`At least ${species.min_total_habitat_tiles} habitat tile(s)`);
  if (species.min_contiguous_tiles > 1) {
    parts.push(`${species.min_contiguous_tiles} contiguous`);
  }
  if (!species.is_producer && species.prey_ids?.length) {
    const prey = species.prey_ids
      .map((p) => p.replace(/_/g, " "))
      .join(", ");
    parts.push(`Eats: ${prey}`);
  }
  return parts.join(". ");
}
