/**
 * Geocoding behind an interface (ARCHITECTURE §9, PRD-10: vendor not chosen).
 * M5 needs none: workers pick a neighbourhood from `service_areas`, and the
 * optional GPS button snaps to the nearest one in the database. Task addresses
 * (M9) will need a real adapter.
 */
export type GeoPoint = { lat: number; lng: number };

export interface GeocodingProvider {
  /** Free-text address → candidate points with a display label. */
  search(text: string): Promise<Array<{ label: string; point: GeoPoint }>>;
}

/** Used until a provider is chosen: finds nothing, so the UI falls back to area pickers. */
export const notConfiguredGeocoder: GeocodingProvider = {
  async search() {
    return [];
  },
};
