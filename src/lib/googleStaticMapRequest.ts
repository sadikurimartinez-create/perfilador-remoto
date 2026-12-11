import 'server-only';
const GOOGLE_MAPS_HOST = 'maps.googleapis.com';
const STATIC_MAP_PATH = '/maps/api/staticmap';

export class ProxyRequestError extends Error {
  constructor(public readonly code: string, public readonly status = 400) {
    super(code);
  }
}

export function serverGoogleMapsKey(): string {
  const key = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (!key) throw new ProxyRequestError("GOOGLE_MAPS_SERVER_KEY_UNAVAILABLE", 503);
  return key;
}

export function parseCoordinate(value: string, label: string): void {
  const parts = value.split(",");
  const lat = Number(parts[0]);
  const lng = Number(parts[1]);
  if (parts.length !== 2 || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new ProxyRequestError(`${label}_INVALID`);
  }
}

export function validateSize(value: string): string {
  const match = /^(\d{2,4})x(\d{2,4})$/.exec(value);
  if (!match) throw new ProxyRequestError("IMAGE_SIZE_INVALID");
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (width < 300 || height < 180 || width > 640 || height > 640) throw new ProxyRequestError("IMAGE_SIZE_OUT_OF_RANGE");
  return value;
}

function validateMarker(value: string): string {
  const tokens = value.split("|");
  let coordinateCount = 0;
  for (const token of tokens) {
    if (/^(color:[a-z0-9]+|label:[A-Z0-9]|size:(tiny|mid|small))$/i.test(token)) continue;
    parseCoordinate(token, "MARKER_COORDINATE");
    coordinateCount += 1;
  }
  if (coordinateCount === 0) throw new ProxyRequestError("MARKER_COORDINATES_REQUIRED");
  return value;
}

function validatePath(value: string): string {
  let coordinateCount = 0;
  for (const token of value.split("|")) {
    if (/^(color:0x[0-9a-f]{6,8}|weight:\d{1,2}|fillcolor:0x[0-9a-f]{6,8}|geodesic:(true|false))$/i.test(token)) continue;
    parseCoordinate(token, "PATH_COORDINATE");
    coordinateCount += 1;
  }
  if (coordinateCount < 2) throw new ProxyRequestError("PATH_COORDINATES_REQUIRED");
  return value;
}

export function buildGoogleStaticMapUpstream(searchParams: URLSearchParams): URL {
  if (searchParams.has("key")) throw new ProxyRequestError("CLIENT_API_KEY_FORBIDDEN");
  const upstream = new URL(`https://${GOOGLE_MAPS_HOST}${STATIC_MAP_PATH}`);
  const size = validateSize(searchParams.get("size") || "640x480");
  const scale = searchParams.get("scale") || "2";
  const maptype = searchParams.get("maptype") || "roadmap";
  if (!/^[12]$/.test(scale)) throw new ProxyRequestError("MAP_SCALE_INVALID");
  if (!["roadmap", "satellite", "hybrid", "terrain"].includes(maptype)) throw new ProxyRequestError("MAP_TYPE_INVALID");
  upstream.searchParams.set("size", size);
  upstream.searchParams.set("scale", scale);
  upstream.searchParams.set("maptype", maptype);

  const center = searchParams.get("center");
  if (center) {
    parseCoordinate(center, "MAP_CENTER");
    upstream.searchParams.set("center", center);
  }
  const zoom = searchParams.get("zoom");
  if (zoom) {
    const parsedZoom = Number(zoom);
    if (!Number.isInteger(parsedZoom) || parsedZoom < 0 || parsedZoom > 21) throw new ProxyRequestError("MAP_ZOOM_INVALID");
    upstream.searchParams.set("zoom", zoom);
  }
  const visibleCoordinates = searchParams.getAll("visible");
  if (visibleCoordinates.length) {
    visibleCoordinates.forEach((coordinate) => parseCoordinate(coordinate, "VISIBLE_COORDINATE"));
    visibleCoordinates.forEach((coordinate) => upstream.searchParams.append("visible", coordinate));
  }
  for (const marker of searchParams.getAll("markers")) upstream.searchParams.append("markers", validateMarker(marker));
  for (const path of searchParams.getAll("path")) upstream.searchParams.append("path", validatePath(path));
  if (!center && !visibleCoordinates.length && !upstream.searchParams.has("markers") && !upstream.searchParams.has("path")) {
    throw new ProxyRequestError("CANONICAL_MAP_GEOMETRY_REQUIRED");
  }
  upstream.searchParams.set("key", serverGoogleMapsKey());
  if (upstream.toString().length > 16_384) throw new ProxyRequestError("GOOGLE_MAP_URL_TOO_LONG");
  return upstream;
}

