export type StreetViewComparison = {
  streetViewImageUrl: string | null;
};

export function buildStreetViewUrl(
  lat: number,
  lng: number,
  options?: { size?: string; fov?: number; pitch?: number; heading?: number; pano?: string }
): string | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat)>90 || Math.abs(lng)>180) return null;

  const size = options?.size ?? "640x640";

  const url = new URL('/api/proxy-image', 'http://internal');
  url.searchParams.set("size", size);
  url.searchParams.set("lat", String(lat));
  url.searchParams.set("lng", String(lng));
  if (options?.pano) url.searchParams.set("pano", options.pano);

  if (typeof options?.fov === "number") {
    url.searchParams.set("fov", String(options.fov));
  }
  if (typeof options?.pitch === "number") {
    url.searchParams.set("pitch", String(options.pitch));
  }
  if (typeof options?.heading === "number") {
    url.searchParams.set("heading", String(options.heading));
  }

  return url.pathname + url.search;
}

export function getStreetViewComparison(
  lat: number,
  lng: number
): StreetViewComparison {
  const streetViewImageUrl = buildStreetViewUrl(lat, lng);
  return { streetViewImageUrl };
}
