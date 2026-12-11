import {ProxyRequestError,serverGoogleMapsKey,parseCoordinate,validateSize,buildGoogleStaticMapUpstream} from '@/lib/googleStaticMapRequest';
import { NextRequest, NextResponse } from "next/server";
import {readBoundedImageResponse} from '@/lib/boundedImageResponse';
import {signGoogleMapsUrl} from '@/lib/googleMapsUrlSigning';
export const dynamic = 'force-dynamic';

const GOOGLE_MAPS_HOST = "maps.googleapis.com";
const STATIC_MAP_PATH = "/maps/api/staticmap";
const STREET_VIEW_PATH = "/maps/api/streetview";
const FETCH_TIMEOUT_MS = 10_000;
const ALLOWED_IMAGE_HOSTS = new Set([
  GOOGLE_MAPS_HOST,
  "basemaps.cartocdn.com",
  "firebasestorage.googleapis.com",
  "storage.googleapis.com",
]);

function buildStreetViewUpstream(searchParams: URLSearchParams): URL {
  const lat = searchParams.get("lat");
  const lng = searchParams.get("lng");
  if (!lat || !lng) throw new ProxyRequestError("STREET_VIEW_COORDINATES_REQUIRED");
  parseCoordinate(`${lat},${lng}`, "STREET_VIEW_COORDINATE");
  const upstream = new URL(`https://${GOOGLE_MAPS_HOST}${STREET_VIEW_PATH}`);
  upstream.searchParams.set("size", validateSize(searchParams.get("size") || "640x480"));
    upstream.searchParams.set("location", `${lat},${lng}`);
    const panoramaId = searchParams.get("pano");
    if (panoramaId) {
      if (!/^[A-Za-z0-9_~-]{1,512}$/.test(panoramaId)) throw new ProxyRequestError("STREET_VIEW_PANORAMA_INVALID");
      upstream.searchParams.delete("location");
      upstream.searchParams.set("pano", panoramaId);
    }
  const numericParams: Record<string, [number, number, string]> = {
    heading: [0, 360, "0"], pitch: [-90, 90, "0"], fov: [10, 120, "90"],
  };
  for (const [name, [minimum, maximum, fallback]] of Object.entries(numericParams)) {
    const value = searchParams.get(name) || fallback;
    const number = Number(value);
    if (!Number.isFinite(number) || number < minimum || number > maximum) throw new ProxyRequestError(`STREET_VIEW_${name.toUpperCase()}_INVALID`);
    upstream.searchParams.set(name, value);
  }
  upstream.searchParams.set("key", serverGoogleMapsKey());
  upstream.searchParams.set("return_error_code", "true");
  upstream.searchParams.set("source", "outdoor");
  return upstream;
}

function validateLegacyUrl(rawUrl: string): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new ProxyRequestError("REMOTE_IMAGE_URL_INVALID");
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port || !ALLOWED_IMAGE_HOSTS.has(url.hostname)) {
    throw new ProxyRequestError("REMOTE_IMAGE_URL_FORBIDDEN");
  }
  if (url.hostname === GOOGLE_MAPS_HOST) {
    if (url.pathname !== STATIC_MAP_PATH && url.pathname !== STREET_VIEW_PATH) throw new ProxyRequestError("REMOTE_IMAGE_PATH_FORBIDDEN");
    url.searchParams.set("key", serverGoogleMapsKey());
    if (url.pathname === STREET_VIEW_PATH) {
      url.searchParams.set("return_error_code", "true");
      url.searchParams.set("source", "outdoor");
    }
  }
  return url;
}

function resolveUpstream(searchParams: URLSearchParams): { provider: string; url: URL } {
  if (searchParams.get("provider") === "google-static-map") {
    return { provider: "GOOGLE_STATIC_MAP", url: buildGoogleStaticMapUpstream(searchParams) };
  }
  if (searchParams.has("lat") || searchParams.has("lng")) {
    return { provider: "GOOGLE_STREET_VIEW", url: buildStreetViewUpstream(searchParams) };
  }
  const rawUrl = searchParams.get("url");
  if (!rawUrl) throw new ProxyRequestError("IMAGE_SOURCE_REQUIRED");
  const url = validateLegacyUrl(rawUrl);
  return { provider: url.hostname === GOOGLE_MAPS_HOST ? "GOOGLE_MAPS_LEGACY" : "APPROVED_IMAGE_HOST", url };
}

export async function GET(request: NextRequest) {
  let provider = "UNRESOLVED";
  let timeout:ReturnType<typeof setTimeout>|undefined;
  try {
    const resolved = resolveUpstream(new URL(request.url).searchParams);
    provider = resolved.provider;
    const controller = new AbortController();
    timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    const upstream=resolved.url.hostname===GOOGLE_MAPS_HOST?signGoogleMapsUrl(resolved.url):resolved.url;
    const response = await fetch(upstream, { signal: controller.signal, redirect: "error", cache: "no-store" });
    if (!response.ok) {
      await response.body?.cancel().catch(()=>{});
      console.warn("[PROXY IMAGE]", { provider, status: response.status, code: "REMOTE_IMAGE_HTTP_ERROR" });
      return new NextResponse("REMOTE_IMAGE_HTTP_ERROR", { status: 502 });
    }
    const contentType = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!contentType.startsWith("image/")) {
      await response.body?.cancel().catch(()=>{});
      console.warn("[PROXY IMAGE]", { provider, status: response.status, code: "REMOTE_CONTENT_TYPE_INVALID" });
      return new NextResponse("REMOTE_CONTENT_TYPE_INVALID", { status: 502 });
    }
    const imageBytes = await readBoundedImageResponse(response);
    const arrayBuffer = imageBytes.buffer as ArrayBuffer;
    console.info("[PROXY IMAGE]", { provider, status: response.status, code: "IMAGE_FETCH_OK", contentType, bytes: arrayBuffer.byteLength });
    return new NextResponse(arrayBuffer, {
      status: 200,
      headers: { "Content-Type": contentType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    if(error instanceof Error&&/^GOOGLE_MAPS_SIGNING_[A-Z_]+$/.test(error.message))return new NextResponse(error.message,{status:503});
    if (error instanceof ProxyRequestError) {
      console.warn("[PROXY IMAGE]", { provider, status: error.status, code: error.code });
      return new NextResponse(error.code, { status: error.status });
    }
    const timedOut = error instanceof Error && error.name === "AbortError";
    const code = timedOut ? "REMOTE_IMAGE_TIMEOUT" : "REMOTE_IMAGE_FETCH_FAILED";
    console.error("[PROXY IMAGE]", { provider, status: timedOut ? 504 : 502, code });
    return new NextResponse(code, { status: timedOut ? 504 : 502 });
  } finally {if(timeout!==undefined)clearTimeout(timeout);}
}
