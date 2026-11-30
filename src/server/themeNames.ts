/**
 * The theme names /admin offers for each kiosk. The runtime image carries src/server but not
 * src/theme or src/ui, so the catalogues cannot be imported from here; themeNames.test.ts holds
 * these lists to the real ones (src/theme/themes.ts for his crate, the wall's TEMA for hers).
 */
export interface ThemeName { id: string; label: string; season?: boolean }

/** His crate's worlds (src/theme/themes.ts THEMES). */
export const CRATE_THEMES: readonly ThemeName[] = [
  { id: "natt", label: "Natt" }, { id: "vikingtid", label: "Vikingtid" }, { id: "romfart", label: "Romfart" },
  { id: "nordlys", label: "Nordlys" }, { id: "havdyp", label: "Havdyp" }, { id: "vulkan", label: "Vulkan" },
  { id: "ringen", label: "Ringen" },
];

/** Her wall's paints (src/ui/src/veggen/logic.ts TEMA). */
export const WALL_THEMES: readonly ThemeName[] = [
  { id: "puss", label: "Puss" }, { id: "leire", label: "Leire" }, { id: "salvie", label: "Salvie" },
  { id: "rose", label: "Rosé" }, { id: "papir", label: "Papir" }, { id: "indigo", label: "Indigo" },
  { id: "jul", label: "Jul", season: true }, { id: "vinter", label: "Vinter", season: true },
  { id: "var", label: "Vår", season: true }, { id: "sommer", label: "Sommer", season: true },
  { id: "host", label: "Høst", season: true },
];
