require("dotenv").config();

const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const pool = require("./db");
const { requireAuth, requireRole, signToken } = require("./auth");

const app = express();
const port = Number(process.env.PORT || 4000);
const api = express.Router();
const demoOutletId = 1;
const MAX_DELIVERY_DISTANCE_KM = 25;
const MAPUR_BOUNDS = { minLat: -1.78, maxLat: -1.58, minLng: 105.93, maxLng: 106.09 };
const allowedOrigins = (process.env.FRONTEND_ORIGIN || "http://localhost:5173,http://127.0.0.1:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error(`Origin ${origin} is not allowed by CORS.`));
  },
}));
app.use(express.json({ limit: "1mb" }));

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function requiredText(value, label, maxLength) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
    throw new HttpError(400, `${label} wajib diisi (maksimal ${maxLength} karakter).`);
  }
  return value.trim();
}

function validCoordinate(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng) &&
    lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

function normalizeGoogleMapsLink(value) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 2048) {
    throw new HttpError(400, "Link Google Maps wajib diisi (maksimal 2048 karakter).");
  }
  const text = value.trim();
  if (/^-?\d{1,2}(?:\.\d+)?\s*,\s*-?\d{1,3}(?:\.\d+)?$/.test(text)) return text;
  let url;
  try {
    url = new URL(text);
  } catch {
    throw new HttpError(400, "Link Google Maps tidak valid.");
  }
  const allowedHost = isAllowedGoogleMapsHost(url.hostname);
  const mapsPath = url.hostname === "maps.app.goo.gl" ||
    (url.hostname === "goo.gl" && url.pathname.startsWith("/maps")) ||
    url.hostname.startsWith("maps.google.") ||
    url.pathname.startsWith("/maps") ||
    Boolean(url.searchParams.get("q") || url.searchParams.get("query") || url.searchParams.get("ll"));
  if (url.protocol !== "https:" || !allowedHost || !mapsPath) {
    throw new HttpError(400, "Gunakan link Google Maps atau maps.app.goo.gl.");
  }
  return url.toString();
}

function isAllowedGoogleMapsHost(hostname) {
  const host = hostname.toLowerCase();
  return host === "maps.app.goo.gl" ||
    host === "goo.gl" ||
    host === "google.com" ||
    host.endsWith(".google.com") ||
    host === "google.co.id" ||
    host.endsWith(".google.co.id");
}

function coordinatesFromText(value) {
  if (typeof value !== "string" || !value) return null;
  const text = value
    .replace(/&amp;/gi, "&")
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\\u003[dD]/g, "=")
    .replace(/\\u0026/g, "&")
    .replace(/\\u002[cC]/g, ",");
  const decimalPatterns = [
    /!3d(-?\d{1,2}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/i,
    /@(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)/,
    /(?:[?&](?:q|query|ll|destination|center)=)(-?\d{1,2}(?:\.\d+)?)(?:%2c|,|\s)+(-?\d{1,3}(?:\.\d+)?)/i,
    /^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/,
  ];
  for (const pattern of decimalPatterns) {
    const match = text.match(pattern);
    if (match) {
      const coordinates = { lat: Number(match[1]), lng: Number(match[2]) };
      if (validCoordinate(coordinates.lat, coordinates.lng)) return coordinates;
    }
  }

  const dms = [...text.matchAll(/(-?\d{1,3})\s*°\s*(\d{1,2})\s*['′]\s*(\d{1,2}(?:\.\d+)?)\s*["″]?\s*([NSEW])/gi)];
  if (dms.length >= 2) {
    const toDecimal = (match) => {
      const degrees = Number(match[1]);
      const value = Math.abs(degrees) + Number(match[2]) / 60 + Number(match[3]) / 3600;
      return match[4].toUpperCase() === "S" || match[4].toUpperCase() === "W" ? -value : value;
    };
    const latitude = dms.find((match) => /[NS]/i.test(match[4]));
    const longitude = dms.find((match) => /[EW]/i.test(match[4]));
    if (latitude && longitude) {
      const coordinates = { lat: toDecimal(latitude), lng: toDecimal(longitude) };
      if (validCoordinate(coordinates.lat, coordinates.lng)) return coordinates;
    }
  }
  return null;
}

function coordinatesFromPin(value) {
  if (typeof value !== "string" || !value) return null;
  const text = value
    .replace(/&amp;/gi, "&")
    .replace(/\\u003[dD]/g, "=")
    .replace(/\\u0026/g, "&")
    .replace(/\\u002[cC]/g, ",");
  const match = text.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/i);
  if (!match) return null;
  const coordinates = { lat: Number(match[1]), lng: Number(match[2]) };
  return validCoordinate(coordinates.lat, coordinates.lng) ? coordinates : null;
}

function coordinatesFromDms(value) {
  if (typeof value !== "string" || !value) return null;
  const dms = [...value.matchAll(/(-?\d{1,3})\s*°\s*(\d{1,2})\s*['′]\s*(\d{1,2}(?:\.\d+)?)\s*["″]?\s*([NSEW])/gi)];
  if (dms.length < 2) return null;
  const toDecimal = (match) => {
    const degrees = Number(match[1]);
    const absolute = Math.abs(degrees) + Number(match[2]) / 60 + Number(match[3]) / 3600;
    return match[4].toUpperCase() === "S" || match[4].toUpperCase() === "W" ? -absolute : absolute;
  };
  const latitude = dms.find((match) => /[NS]/i.test(match[4]));
  const longitude = dms.find((match) => /[EW]/i.test(match[4]));
  if (!latitude || !longitude) return null;
  const coordinates = { lat: toDecimal(latitude), lng: toDecimal(longitude) };
  return validCoordinate(coordinates.lat, coordinates.lng) ? coordinates : null;
}

function coordinatesFromMapsQuery(value) {
  if (typeof value !== "string" || !value) return null;
  const candidates = [value];
  try {
    candidates.push(decodeURIComponent(value));
  } catch {
    candidates.push(value.replace(/%2c/gi, ","));
  }
  for (const candidate of candidates) {
    const queryMatch = candidate.match(/[?&](?:q|ll|center)=(-?\d{1,2}(?:\.\d+)?)(?:%2c|,|\s)+(-?\d{1,3}(?:\.\d+)?)/i);
    const directMatch = candidate.match(/^(-?\d{1,2}(?:\.\d+)?)(?:%2c|,|\s)+(-?\d{1,3}(?:\.\d+)?)$/i);
    const match = queryMatch || directMatch;
    if (match) {
      const point = { lat: Number(match[1]), lng: Number(match[2]) };
      if (validCoordinate(point.lat, point.lng)) return point;
    }
    const dms = coordinatesFromDms(candidate);
    if (dms) return dms;
    if (!queryMatch && !directMatch) {
      const raw = coordinatesFromText(candidate);
      if (raw && !candidate.includes("@")) return raw;
    }
  }
  return null;
}

function coordinatesFromMapsLink(value) {
  const raw = coordinatesFromText(value);
  if (raw && !/^https?:/i.test(value)) return raw;
  let url;
  try {
    url = new URL(value);
  } catch {
    return coordinatesFromText(value);
  }
  const pin = coordinatesFromPin(url.href);
  if (pin) return pin;
  const queryCoordinates = ["q", "ll", "center", "query", "destination"]
    .map((key) => url.searchParams.get(key))
    .filter(Boolean)
    .map(coordinatesFromMapsQuery)
    .find(Boolean);
  if (queryCoordinates) return queryCoordinates;
  return coordinatesFromText(url.href);
}

const LOCAL_AREAS = {
  dermaga: { lat: -1.6250, lng: 106.0510 },
  "mapur-utara": { lat: -1.6550, lng: 106.0350 },
  "pusat-mapur": { lat: -1.6900, lng: 106.0180 },
  "perbatasan-mapur": { lat: -1.7450, lng: 105.9850 },
};

function getDeliveryTarget(body) {
  const areaCode = typeof body.areaCode === "string" ? body.areaCode : "";
  if (areaCode && !Object.hasOwn(LOCAL_AREAS, areaCode)) {
    throw new HttpError(400, "Area pengantaran lokal tidak valid.");
  }
  const hasLatitude = body.lat !== undefined && body.lat !== null && body.lat !== "";
  const hasLongitude = body.lng !== undefined && body.lng !== null && body.lng !== "";
  if (hasLatitude !== hasLongitude) throw new HttpError(400, "Koordinat Google Maps harus berisi latitude dan longitude.");
  let coordinates = hasLatitude
    ? { lat: Number(body.lat), lng: Number(body.lng) }
    : LOCAL_AREAS[areaCode] || null;
  const mapsUrl = body.mapsUrl
    ? normalizeGoogleMapsLink(body.mapsUrl)
    : coordinates
      ? `https://www.google.com/maps/search/?api=1&query=${coordinates.lat},${coordinates.lng}`
      : "";
  if (!mapsUrl) throw new HttpError(400, "Link Google Maps atau koordinat lokasi wajib diisi.");
  const linkedCoordinates = coordinatesFromMapsLink(mapsUrl);
  if (coordinates && linkedCoordinates &&
      (Math.abs(coordinates.lat - linkedCoordinates.lat) > 0.00001 ||
       Math.abs(coordinates.lng - linkedCoordinates.lng) > 0.00001)) {
    throw new HttpError(400, "Koordinat tidak cocok dengan link Google Maps.");
  }
  if (!coordinates) coordinates = linkedCoordinates || LOCAL_AREAS[body.areaCode];
  if (coordinates && !validCoordinate(coordinates.lat, coordinates.lng)) {
    throw new HttpError(400, "Koordinat Google Maps tidak valid.");
  }
  if (coordinates) return { mapsUrl, areaCode, coordinates };
  throw new HttpError(422, "Koordinat tidak ditemukan. Gunakan tautan lokasi spesifik atau pilih lokasi cepat Desa Mapur.");
}

function calculateDeliveryFee(distanceKm) {
  if (distanceKm <= 3) return 3000;
  if (distanceKm <= 8) return 5000;
  if (distanceKm <= 15) return 7000;
  if (distanceKm <= MAX_DELIVERY_DISTANCE_KM) return 10000;
  return 0;
}

function isWithinMapurBounds(coordinates) {
  return coordinates.lat >= MAPUR_BOUNDS.minLat &&
    coordinates.lat <= MAPUR_BOUNDS.maxLat &&
    coordinates.lng >= MAPUR_BOUNDS.minLng &&
    coordinates.lng <= MAPUR_BOUNDS.maxLng;
}

function outsideMapurMessage(distanceKm) {
  return `Di luar jangkauan pengantaran (khusus wilayah 6 dusun Desa Mapur, maks. 25 km). Jarak terdeteksi: ${formatDistance(distanceKm)} km dari Outlet Dusun Tuing.`;
}

function getPaymentMethod(value) {
  const method = value || "QRIS";
  if (!["QRIS", "COD", "TRANSFER"].includes(method)) throw new HttpError(400, "Metode pembayaran tidak valid.");
  return method;
}

function normalizeItems(items) {
  if (!Array.isArray(items) || items.length === 0 || items.length > 30) {
    throw new HttpError(400, "Keranjang harus berisi 1 sampai 30 jenis produk.");
  }
  const quantities = new Map();
  for (const item of items) {
    const itemId = Number(item.itemId);
    const quantity = Number(item.quantity);
    if (!Number.isInteger(itemId) || itemId < 1 || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      throw new HttpError(400, "Produk atau jumlah dalam keranjang tidak valid.");
    }
    const combined = (quantities.get(itemId) || 0) + quantity;
    if (combined > 99) throw new HttpError(400, "Jumlah tiap produk maksimal 99.");
    quantities.set(itemId, combined);
  }
  return [...quantities.entries()].map(([itemId, quantity]) => ({ itemId, quantity }));
}

function haversineDistanceKm(origin, destination) {
  const haversine = Math.max(0,
    Math.sin(((destination.lat - origin.lat) * Math.PI / 180) / 2) ** 2 +
    Math.cos(origin.lat * Math.PI / 180) *
    Math.cos(destination.lat * Math.PI / 180) *
    Math.sin(((destination.lng - origin.lng) * Math.PI / 180) / 2) ** 2,
  );
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(haversine)));
}

async function getRouting(origin, destination) {
  const straightLineMeters = haversineDistanceKm(origin, destination) * 1000;
  const fallback = {
    distanceKm: straightLineMeters / 1000,
    route: { type: "LineString", coordinates: [[origin.lng, origin.lat], [destination.lng, destination.lat]] },
    source: "straight-line",
  };

  const baseUrl = process.env.OSRM_BASE_URL || "https://router.project-osrm.org";
  const url = `${baseUrl.replace(/\/$/, "")}/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson&steps=false`;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) {
      console.warn(`OSRM returned HTTP ${response.status}; using straight-line distance.`);
      return fallback;
    }
    const result = await response.json();
    const route = result.routes && result.routes[0];
    if (result.code !== "Ok" || !route || !Number.isFinite(route.distance) || !route.geometry) {
      console.warn("OSRM did not return a route; using straight-line distance.");
      return fallback;
    }
    const coordinates = route.geometry.coordinates;
    if (!Array.isArray(coordinates) || coordinates.length < 2) {
      console.warn("OSRM returned an invalid route geometry; using straight-line distance.");
      return fallback;
    }
    const routeStart = { lng: Number(coordinates[0][0]), lat: Number(coordinates[0][1]) };
    const routeEnd = {
      lng: Number(coordinates[coordinates.length - 1][0]),
      lat: Number(coordinates[coordinates.length - 1][1]),
    };
    const endpointDistanceMeters = (pointA, pointB) => {
      const dLat = (pointB.lat - pointA.lat) * Math.PI / 180;
      const dLng = (pointB.lng - pointA.lng) * Math.PI / 180;
      const latA = pointA.lat * Math.PI / 180;
      const latB = pointB.lat * Math.PI / 180;
      const a = Math.sin(dLat / 2) ** 2 +
        Math.cos(latA) * Math.cos(latB) * Math.sin(dLng / 2) ** 2;
      return 6371000 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
    };
    if (
      !Number.isFinite(routeStart.lat) || !Number.isFinite(routeStart.lng) ||
      !Number.isFinite(routeEnd.lat) || !Number.isFinite(routeEnd.lng) ||
      endpointDistanceMeters(origin, routeStart) > 500 ||
      endpointDistanceMeters(destination, routeEnd) > 500 ||
      route.distance < straightLineMeters * 0.9
    ) {
      console.warn("OSRM route does not match the requested endpoints; using straight-line distance.");
      return fallback;
    }
    return {
      distanceKm: route.distance / 1000,
      route: route.geometry,
      source: "osrm",
    };
  } catch (error) {
    console.warn(`OSRM unavailable (${error.message}); using straight-line distance.`);
    return fallback;
  }
}

function validMapsFetchUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new HttpError(400, "Tautan Google Maps tidak valid.");
  }
  const host = url.hostname.toLowerCase();
  const isMapsPage = host === "maps.app.goo.gl" ||
    (host === "goo.gl" && url.pathname.startsWith("/maps")) ||
    host.startsWith("maps.google.") ||
    url.pathname.startsWith("/maps") ||
    Boolean(url.searchParams.get("q") || url.searchParams.get("query") || url.searchParams.get("ll"));
  if (
    url.protocol !== "https:" || url.port || url.username || url.password ||
    !isAllowedGoogleMapsHost(host) || !isMapsPage
  ) {
    throw new HttpError(400, "Tautan hanya boleh mengarah ke halaman Google Maps.");
  }
  return url;
}

async function readResponsePrefix(response, maxBytes) {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytesRead = 0;
  let text = "";
  try {
    while (bytesRead < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      const remaining = maxBytes - bytesRead;
      const chunk = value.subarray(0, remaining);
      bytesRead += chunk.byteLength;
      text += decoder.decode(chunk, { stream: bytesRead < maxBytes });
      if (chunk.byteLength < value.byteLength) {
        await reader.cancel();
        break;
      }
    }
    text += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  return text;
}

function htmlAttribute(tag, attribute) {
  const match = tag.match(new RegExp(`\\b${attribute}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return match?.[1] ?? match?.[2] ?? match?.[3] ?? "";
}

function googleMapsImageCoordinates(html) {
  const tags = html.match(/<meta\b[^>]*>/gi) || [];
  for (const tag of tags) {
    const property = htmlAttribute(tag, "property") || htmlAttribute(tag, "name");
    if (property.toLowerCase() !== "og:image") continue;
    const content = htmlAttribute(tag, "content")
      .replace(/&amp;/gi, "&")
      .replace(/&quot;/gi, '"')
      .replace(/&#0*39;|&apos;/gi, "'");
    const coordinates = coordinatesFromMapsQuery(content);
    if (coordinates) return coordinates;
  }
  return null;
}

function coordinatesFromResolvedMaps(urlValue, html) {
  const pin = coordinatesFromPin(urlValue) || coordinatesFromPin(html);
  if (pin) return pin;
  const imageCoordinates = googleMapsImageCoordinates(html);
  if (imageCoordinates) return imageCoordinates;

  let url;
  try {
    url = new URL(urlValue);
  } catch {
    url = null;
  }
  const queryCoordinates = url
    ? ["q", "ll", "center", "query", "destination"]
      .map((key) => url.searchParams.get(key))
      .filter(Boolean)
      .map(coordinatesFromMapsQuery)
      .find(Boolean)
    : null;
  if (queryCoordinates) return queryCoordinates;

  const htmlQuery = html.match(/(?:[?&](?:q|ll|center)=)[^"'<>\\s]+/i)?.[0];
  const embeddedQueryCoordinates = coordinatesFromMapsQuery(htmlQuery || "");
  if (embeddedQueryCoordinates) return embeddedQueryCoordinates;

  const dms = coordinatesFromDms(urlValue) || coordinatesFromDms(html);
  if (dms) return dms;
  return (url && coordinatesFromText(url.href)) || coordinatesFromText(html);
}

async function resolveGoogleMapsCoordinates(value) {
  const normalized = normalizeGoogleMapsLink(value);
  const rawCoordinates = coordinatesFromText(normalized);
  if (rawCoordinates && !/^https?:/i.test(normalized)) {
    return { coordinates: rawCoordinates, resolvedUrl: normalized };
  }

  let currentUrl = validMapsFetchUrl(normalized);
  const isShortLink = currentUrl.hostname === "maps.app.goo.gl" ||
    (currentUrl.hostname === "goo.gl" && currentUrl.pathname.startsWith("/maps"));
  if (!isShortLink) {
    const directCoordinates = coordinatesFromResolvedMaps(currentUrl.toString(), "");
    if (directCoordinates) {
      return {
        coordinates: directCoordinates,
        resolvedUrl: `https://www.google.com/maps?q=${directCoordinates.lat},${directCoordinates.lng}`,
      };
    }
  }
  const controller = AbortSignal.timeout(10000);
  let pageText = "";
  let coordinates = coordinatesFromPin(currentUrl.toString());
  if (coordinates) return { coordinates, resolvedUrl: `https://www.google.com/maps?q=${coordinates.lat},${coordinates.lng}` };

  for (let redirects = 0; redirects <= 6; redirects += 1) {
    let response;
    try {
      response = await fetch(currentUrl, { redirect: "manual", signal: controller });
    } catch (error) {
      if (error.name === "TimeoutError" || error.name === "AbortError") {
        throw new HttpError(504, "Waktu membuka tautan Google Maps habis. Coba lagi.");
      }
      throw new HttpError(502, "Tautan Google Maps tidak dapat dijangkau.");
    }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location) throw new HttpError(422, "Google Maps tidak menyediakan tujuan tautan.");
      if (redirects === 6) throw new HttpError(422, "Tautan Google Maps terlalu banyak dialihkan.");
      currentUrl = validMapsFetchUrl(new URL(location, currentUrl).toString());
      coordinates = coordinatesFromPin(currentUrl.toString());
      if (coordinates) break;
      continue;
    }
    if (!response.ok) throw new HttpError(422, "Tautan Google Maps tidak dapat dibuka.");
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("text/html")) pageText = await readResponsePrefix(response, 512 * 1024);
    break;
  }

  coordinates = coordinates || coordinatesFromResolvedMaps(currentUrl.toString(), pageText);
  if (!coordinates) {
    throw new HttpError(422, "Koordinat tidak ditemukan. Pastikan tautan menunjuk ke lokasi Google Maps yang spesifik.");
  }
  return {
    coordinates,
    resolvedUrl: `https://www.google.com/maps?q=${coordinates.lat},${coordinates.lng}`,
  };
}

function formatDistance(distanceKm) {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(distanceKm);
}

function formatRupiah(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

async function mapsDeliveryQuote(coordinates) {
  const [[outlet]] = await pool.query(
    `SELECT ST_Longitude(location) AS lng, ST_Latitude(location) AS lat
       FROM outlets WHERE outlet_id = ?`,
    [demoOutletId],
  );
  if (!outlet) throw new HttpError(503, "Outlet belum tersedia.");
  const routing = await getRouting(
    { lat: Number(outlet.lat), lng: Number(outlet.lng) },
    coordinates,
  );
  const distanceKm = Math.round(haversineDistanceKm(
    { lat: Number(outlet.lat), lng: Number(outlet.lng) },
    coordinates,
  ) * 100) / 100;
  const inCoverage = distanceKm <= MAX_DELIVERY_DISTANCE_KM && isWithinMapurBounds(coordinates);
  const shippingFee = inCoverage ? calculateDeliveryFee(distanceKm) : null;
  const message = inCoverage
    ? `Jarak ${formatDistance(distanceKm)} km dari Outlet Dusun Tuing. Ongkir ${formatRupiah(shippingFee)}.`
    : outsideMapurMessage(distanceKm);
  return {
    lat: coordinates.lat,
    lng: coordinates.lng,
    distanceKm,
    shippingFee,
    inCoverage,
    message,
    source: "haversine",
    routingSource: routing.source,
    route: routing.route,
  };
}

async function getOrderSummary(orderId, connection = pool) {
  const [orders] = await connection.query(
    `SELECT o.order_id, o.user_id, o.outlet_id, o.subtotal, o.total_amount,
            o.payment_method, o.payment_status, o.payment_expires_at,
            o.delivery_address, o.delivery_note, o.delivery_maps_url,
            ST_AsText(o.delivery_location, 'axis-order=long-lat') AS location_wkt,
            o.order_status, o.created_at, d.delivery_id, d.courier_id, d.distance_km,
            d.delivery_fee, d.delivery_status, d.route_geojson, c.full_name AS courier_name,
            u.full_name AS customer_name, u.phone_number AS customer_phone,
            r.rating AS review_rating, r.comment AS review_comment, r.tags AS review_tags,
            r.created_at AS review_created_at
       FROM orders o
       LEFT JOIN deliveries d ON d.order_id = o.order_id
       LEFT JOIN users c ON c.user_id = d.courier_id
       LEFT JOIN order_reviews r ON r.order_id = o.order_id
       JOIN users u ON u.user_id = o.user_id
      WHERE o.order_id = ?`,
    [orderId],
  );
  if (!orders.length) return null;
  const [items] = await connection.query(
    `SELECT oi.item_id, oi.item_name, oi.quantity, oi.unit_price, oi.cost_price, oi.line_total
       FROM order_items oi WHERE oi.order_id = ? ORDER BY oi.order_item_id`,
    [orderId],
  );
  const order = orders[0];
  const review = order.review_rating == null ? null : {
    rating: order.review_rating,
    comment: order.review_comment,
    tags: parseJsonColumn(order.review_tags, []),
    created_at: order.review_created_at,
  };
  delete order.review_rating;
  delete order.review_comment;
  delete order.review_tags;
  delete order.review_created_at;
  return { ...order, items, review };
}

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function parseJsonColumn(value, fallback) {
  if (value == null) return fallback;
  return typeof value === "string" ? JSON.parse(value) : value;
}

api.get("/health", asyncRoute(async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ status: "ok", database: "connected" });
}));

api.post("/auth/register", asyncRoute(async (req, res) => {
  const fullName = requiredText(req.body.fullName, "Nama", 100);
  const phone = requiredText(req.body.phone, "Nomor telepon", 15);
  const password = req.body.password;
  if (!/^\+?[0-9]{8,15}$/.test(phone)) throw new HttpError(400, "Nomor telepon harus berisi 8–15 digit.");
  if (typeof password !== "string" || password.length < 8 || password.length > 72) {
    throw new HttpError(400, "Kata sandi harus terdiri dari 8–72 karakter.");
  }
  const [existing] = await pool.query("SELECT user_id FROM users WHERE phone_number = ?", [phone]);
  if (existing.length) throw new HttpError(409, "Nomor telepon sudah terdaftar.");

  const passwordHash = await bcrypt.hash(password, 12);
  const [result] = await pool.query(
    "INSERT INTO users (full_name,phone_number,password_hash,role) VALUES (?,?,?,'CUSTOMER')",
    [fullName, phone, passwordHash],
  );
  const user = { user_id: result.insertId, full_name: fullName, phone_number: phone, role: "CUSTOMER" };
  res.status(201).json({ token: signToken(user), user });
}));

api.post("/auth/login", asyncRoute(async (req, res) => {
  const phone = requiredText(req.body.phone, "Nomor telepon", 15);
  const password = req.body.password;
  if (typeof password !== "string" || !password) throw new HttpError(400, "Kata sandi wajib diisi.");
  const [rows] = await pool.query(
    "SELECT user_id,full_name,phone_number,password_hash,role FROM users WHERE phone_number = ? AND is_active = 1",
    [phone],
  );
  if (!rows.length || !(await bcrypt.compare(password, rows[0].password_hash))) {
    throw new HttpError(401, "Nomor telepon atau kata sandi tidak cocok.");
  }
  const { password_hash: _passwordHash, ...user } = rows[0];
  res.json({ token: signToken(user), user });
}));

api.get("/auth/me", requireAuth, asyncRoute(async (req, res) => {
  const [rows] = await pool.query(
    "SELECT user_id,full_name,phone_number,role FROM users WHERE user_id = ? AND is_active = 1",
    [req.user.sub],
  );
  if (!rows.length) throw new HttpError(401, "Akun tidak aktif atau tidak ditemukan.");
  res.json({ user: rows[0] });
}));

api.get("/store", asyncRoute(async (_req, res) => {
  const [[outlet]] = await pool.query(
    `SELECT outlet_id, outlet_name, phone_number, base_delivery_fee, fee_per_km, is_open,
            ST_AsText(location, 'axis-order=long-lat') AS location_wkt,
            ST_AsGeoJSON(coverage_area) AS coverage_geojson
       FROM outlets ORDER BY outlet_id LIMIT 1`,
  );
  if (!outlet) throw new HttpError(503, "Data outlet belum tersedia di database.");
  const [menu] = await pool.query(
    `SELECT item_id, outlet_id, item_name, description, category, price, stock, image_url, is_available
       FROM menu_items WHERE outlet_id = ? AND is_available = 1 ORDER BY item_id`,
    [outlet.outlet_id],
  );
  res.json({ outlet, menu });
}));

api.post("/maps/resolve", asyncRoute(async (req, res) => {
  const url = requiredText(req.body.url, "Link Google Maps", 2048);
  const { coordinates } = await resolveGoogleMapsCoordinates(url);
  const quote = await mapsDeliveryQuote(coordinates);
  res.json({
    lat: quote.lat,
    lng: quote.lng,
    distanceKm: quote.distanceKm,
    shippingFee: quote.shippingFee,
    inCoverage: quote.inCoverage,
    message: quote.message,
    source: quote.source,
    routingSource: quote.routingSource,
    resolvedMapUrl: `https://www.google.com/maps?q=${quote.lat},${quote.lng}`,
  });
}));

api.post("/quote", asyncRoute(async (req, res) => {
  const target = getDeliveryTarget(req.body);
  const quote = await mapsDeliveryQuote(target.coordinates);
  res.json({
    covered: quote.inCoverage,
    distanceKm: quote.distanceKm,
    deliveryFee: quote.shippingFee,
    route: quote.route,
    source: quote.source,
    routingSource: quote.routingSource,
    error: quote.inCoverage ? undefined : quote.message,
  });
}));

api.post("/orders", requireAuth, requireRole("CUSTOMER"), asyncRoute(async (req, res) => {
  const address = requiredText(req.body.address, "Alamat pengantaran", 255);
  const deliveryNote = typeof req.body.deliveryNote === "string" ? req.body.deliveryNote.trim().slice(0, 500) : "";
  const target = getDeliveryTarget(req.body);
  const paymentMethod = getPaymentMethod(req.body.paymentMethod);
  const paymentConfirmed = req.body.paymentConfirmed === true;
  if (paymentConfirmed && paymentMethod === "COD") {
    throw new HttpError(400, "Pembayaran COD tidak dapat dikonfirmasi sebelum diterima kurir.");
  }
  const items = normalizeItems(req.body.items);
  const connection = await pool.getConnection();
  let committed = false;
  try {
    await connection.beginTransaction();
    const [[outlet]] = await connection.query(
      `SELECT outlet_id, is_open, ST_Longitude(location) AS lng,
              ST_Latitude(location) AS lat
         FROM outlets WHERE outlet_id = ? FOR UPDATE`,
      [demoOutletId],
    );
    if (!outlet) throw new HttpError(503, "Outlet belum tersedia.");
    if (!outlet.is_open) throw new HttpError(409, "Dapur sedang tutup sementara. Silakan pesan kembali saat outlet buka.");
    const placeholders = items.map(() => "?").join(",");
    const [products] = await connection.query(
      `SELECT item_id,item_name,price,cost_price,stock FROM menu_items
        WHERE outlet_id = ? AND is_available = 1 AND item_id IN (${placeholders}) FOR UPDATE`,
      [outlet.outlet_id, ...items.map((item) => item.itemId)],
    );
    if (products.length !== items.length) throw new HttpError(400, "Salah satu produk sudah tidak tersedia.");
    const productMap = new Map(products.map((product) => [product.item_id, product]));
    let subtotal = 0;
    for (const item of items) {
      const product = productMap.get(item.itemId);
      if (product.stock < item.quantity) throw new HttpError(409, `Stok ${product.item_name} tidak mencukupi.`);
      subtotal += Number(product.price) * item.quantity;
    }
    const routing = await getRouting({ lat: Number(outlet.lat), lng: Number(outlet.lng) }, target.coordinates);
    const distanceKm = Math.round(haversineDistanceKm(
      { lat: Number(outlet.lat), lng: Number(outlet.lng) },
      target.coordinates,
    ) * 100) / 100;
    if (distanceKm > MAX_DELIVERY_DISTANCE_KM || !isWithinMapurBounds(target.coordinates)) {
      throw new HttpError(422, outsideMapurMessage(distanceKm));
    }
    const deliveryFee = calculateDeliveryFee(distanceKm);
    const total = subtotal + deliveryFee;
    const [orderResult] = await connection.query(
      `INSERT INTO orders (user_id,outlet_id,subtotal,total_amount,payment_method,
                           payment_status,payment_expires_at,delivery_address,delivery_note,delivery_maps_url,delivery_location,order_status)
       VALUES (?,?,?,?,?,?,CASE WHEN ? IN ('QRIS','TRANSFER') THEN DATE_ADD(NOW(), INTERVAL 15 MINUTE) ELSE NULL END,
               ?,?,?,CASE WHEN ? IS NULL THEN NULL ELSE ST_GeomFromText(?,4326,'axis-order=long-lat') END,
               'PENDING_CONFIRMATION')`,
      [
        req.user.sub,
        outlet.outlet_id,
        subtotal,
        total,
        paymentMethod,
        paymentConfirmed ? "AWAITING_VERIFICATION" : "UNPAID",
        paymentMethod,
        address,
        deliveryNote,
        target.mapsUrl,
        target.coordinates ? `POINT(${target.coordinates.lng} ${target.coordinates.lat})` : null,
        target.coordinates ? `POINT(${target.coordinates.lng} ${target.coordinates.lat})` : null,
      ],
    );
    for (const item of items) {
      const product = productMap.get(item.itemId);
      const lineTotal = Number(product.price) * item.quantity;
      await connection.query(
        `INSERT INTO order_items (order_id,item_id,item_name,quantity,unit_price,cost_price,line_total)
         VALUES (?,?,?,?,?,?,?)`,
        [orderResult.insertId, item.itemId, product.item_name, item.quantity, product.price, product.cost_price, lineTotal],
      );
      await connection.query("UPDATE menu_items SET stock = stock - ? WHERE item_id = ?", [item.quantity, item.itemId]);
    }
    await connection.query(
      `INSERT INTO deliveries (order_id,courier_id,distance_km,delivery_fee,delivery_status,route_geojson)
       VALUES (?,NULL,?,?, 'WAITING_ASSIGNMENT',?)`,
      [orderResult.insertId, distanceKm, deliveryFee, routing.route ? JSON.stringify(routing.route) : null],
    );
    await connection.commit();
    committed = true;
    res.status(201).json({
      order: await getOrderSummary(orderResult.insertId),
      route_source: routing.source,
    });
  } finally {
    if (!committed) await connection.rollback();
    connection.release();
  }
}));

api.get("/orders", requireAuth, requireRole("CUSTOMER"), asyncRoute(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT order_id FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`,
    [req.user.sub],
  );
  const orders = await Promise.all(rows.map((row) => getOrderSummary(row.order_id)));
  res.json({ orders });
}));

api.patch("/orders/:orderId/cancel", requireAuth, requireRole("CUSTOMER"), asyncRoute(async (req, res) => {
  const connection = await pool.getConnection();
  let committed = false;
  try {
    await connection.beginTransaction();
    const [result] = await connection.query(
      `UPDATE orders SET order_status='CANCELLED'
        WHERE order_id=? AND user_id=? AND order_status IN ('PENDING_CONFIRMATION','PREPARING')`,
      [req.params.orderId, req.user.sub],
    );
    if (!result.affectedRows) throw new HttpError(409, "Pesanan tidak ditemukan atau sudah diproses.");
    const [items] = await connection.query("SELECT item_id,quantity FROM order_items WHERE order_id=?", [req.params.orderId]);
    for (const item of items) {
      await connection.query("UPDATE menu_items SET stock=stock+? WHERE item_id=?", [item.quantity, item.item_id]);
    }
    await connection.query("DELETE FROM deliveries WHERE order_id=?", [req.params.orderId]);
    await connection.commit();
    committed = true;
    res.json({ order: await getOrderSummary(req.params.orderId) });
  } finally {
    if (!committed) await connection.rollback();
    connection.release();
  }
}));

api.patch("/orders/:orderId/payment-confirmation", requireAuth, requireRole("CUSTOMER"), asyncRoute(async (req, res) => {
  const [result] = await pool.query(
    `UPDATE orders SET payment_status='AWAITING_VERIFICATION'
      WHERE order_id=? AND user_id=? AND order_status='PENDING_CONFIRMATION'
        AND payment_method IN ('QRIS','TRANSFER') AND payment_status='UNPAID'
        AND (payment_expires_at IS NULL OR payment_expires_at > NOW())`,
    [req.params.orderId, req.user.sub],
  );
  if (!result.affectedRows) throw new HttpError(409, "Pesanan tidak ditemukan atau pembayaran sudah dikonfirmasi.");
  res.json({ order: await getOrderSummary(req.params.orderId) });
}));

api.patch("/orders/:orderId/received", requireAuth, requireRole("CUSTOMER"), asyncRoute(async (req, res) => {
  const connection = await pool.getConnection();
  let committed = false;
  try {
    await connection.beginTransaction();
    const [[order]] = await connection.query(
      `SELECT o.order_id,o.payment_method,d.delivery_id,d.delivery_status
         FROM orders o JOIN deliveries d ON d.order_id=o.order_id
        WHERE o.order_id=? AND o.user_id=? AND o.order_status='ON_DELIVERY'
        FOR UPDATE`,
      [req.params.orderId, req.user.sub],
    );
    if (!order || !["PICKUP", "ON_DELIVERY"].includes(order.delivery_status)) {
      throw new HttpError(409, "Pesanan tidak tersedia untuk dikonfirmasi diterima.");
    }
    await connection.query(
      "UPDATE deliveries SET delivery_status='DELIVERED' WHERE delivery_id=?",
      [order.delivery_id],
    );
    await connection.query(
      `UPDATE orders SET order_status='COMPLETED',
         payment_status=CASE WHEN payment_method='COD' THEN 'VERIFIED' ELSE payment_status END
        WHERE order_id=?`,
      [order.order_id],
    );
    await connection.commit();
    committed = true;
  } finally {
    if (!committed) await connection.rollback();
    connection.release();
  }
  res.json({ order: await getOrderSummary(req.params.orderId) });
}));

api.post("/orders/:orderId/review", requireAuth, requireRole("CUSTOMER"), asyncRoute(async (req, res) => {
  const rating = Number(req.body.rating);
  const comment = typeof req.body.comment === "string" ? req.body.comment.trim() : "";
  const allowedTags = ["Ikan Asap Segar & Wangi", "Sambal Mantap", "Pengantaran Cepat", "Porsi Pas"];
  const tags = Array.isArray(req.body.tags)
    ? [...new Set(req.body.tags.filter((tag) => allowedTags.includes(tag)))]
    : [];
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new HttpError(400, "Rating harus dipilih antara 1 sampai 5 bintang.");
  }
  if (comment.length > 500) throw new HttpError(400, "Komentar maksimal 500 karakter.");

  const [[order]] = await pool.query(
    "SELECT order_id FROM orders WHERE order_id=? AND user_id=? AND order_status='COMPLETED'",
    [req.params.orderId, req.user.sub],
  );
  if (!order) throw new HttpError(409, "Ulasan hanya dapat diberikan untuk pesanan selesai milik Anda.");
  const [existing] = await pool.query("SELECT review_id FROM order_reviews WHERE order_id=?", [order.order_id]);
  if (existing.length) throw new HttpError(409, "Ulasan untuk pesanan ini sudah pernah dikirim.");

  const [result] = await pool.query(
    "INSERT INTO order_reviews (order_id,user_id,rating,comment,tags) VALUES (?,?,?,?,?)",
    [order.order_id, req.user.sub, rating, comment, JSON.stringify(tags)],
  );
  const [[review]] = await pool.query(
    "SELECT review_id,order_id,rating,comment,tags,created_at FROM order_reviews WHERE review_id=?",
    [result.insertId],
  );
  review.tags = parseJsonColumn(review.tags, []);
  res.status(201).json({ review });
}));

api.get("/reviews", asyncRoute(async (_req, res) => {
  const [reviews] = await pool.query(
    `SELECT r.review_id,r.order_id,r.rating,r.comment,r.tags,r.created_at,
            u.full_name AS customer_name
       FROM order_reviews r JOIN users u ON u.user_id=r.user_id
      ORDER BY r.created_at DESC,r.review_id DESC`,
  );
  if (reviews.length) {
    const orderIds = reviews.map((review) => review.order_id);
    const [items] = await pool.query(
      `SELECT order_id,item_name,quantity FROM order_items
        WHERE order_id IN (?) ORDER BY order_id,order_item_id`,
      [orderIds],
    );
    const itemsByOrder = new Map();
    for (const item of items) {
      if (!itemsByOrder.has(item.order_id)) itemsByOrder.set(item.order_id, []);
      itemsByOrder.get(item.order_id).push({ item_name: item.item_name, quantity: item.quantity });
    }
    for (const review of reviews) {
      review.tags = parseJsonColumn(review.tags, []);
      review.items = itemsByOrder.get(review.order_id) || [];
    }
  }
  const reviewCount = reviews.length;
  const ratingAverage = reviewCount
    ? Math.round(reviews.reduce((sum, review) => sum + Number(review.rating), 0) / reviewCount * 10) / 10
    : 0;
  res.json({ reviews, review_count: reviewCount, rating_average: ratingAverage });
}));

api.get("/admin/summary", requireAuth, requireRole("ADMIN"), asyncRoute(async (_req, res) => {
  const [[stats]] = await pool.query(
    `SELECT COUNT(*) AS order_count,
            SUM(order_status IN ('PENDING_CONFIRMATION','PREPARING')) AS pending_count,
            SUM(order_status='ON_DELIVERY') AS confirmed_count,
            COALESCE(SUM(CASE WHEN order_status<>'CANCELLED' THEN total_amount ELSE 0 END),0) AS revenue
       FROM orders`,
  );
  const [[deliveryStats]] = await pool.query(
    `SELECT SUM(d.delivery_status='WAITING_ASSIGNMENT' AND o.order_status='PREPARING') AS waiting_count,
            SUM(o.order_status='ON_DELIVERY') AS on_delivery_count
       FROM deliveries d JOIN orders o ON o.order_id=d.order_id`,
  );
  res.json({ ...stats, ...deliveryStats });
}));

api.get("/admin/menu", requireAuth, requireRole("ADMIN"), asyncRoute(async (_req, res) => {
  const [menu] = await pool.query(
    `SELECT item_id,outlet_id,item_name,description,category,price,cost_price,stock,image_url,is_available
       FROM menu_items WHERE outlet_id=? ORDER BY item_id`,
    [demoOutletId],
  );
  res.json({ menu });
}));

api.get("/admin/orders", requireAuth, requireRole("ADMIN"), asyncRoute(async (_req, res) => {
  const [rows] = await pool.query("SELECT order_id FROM orders ORDER BY created_at DESC LIMIT 100");
  res.json({ orders: await Promise.all(rows.map((row) => getOrderSummary(row.order_id))) });
}));

api.patch("/admin/orders/:orderId", requireAuth, requireRole("ADMIN"), asyncRoute(async (req, res) => {
  const status = req.body.status;
  if (!["PREPARING", "CANCELLED"].includes(status)) {
    throw new HttpError(400, "Status pesanan tidak valid.");
  }
  const connection = await pool.getConnection();
  let committed = false;
  try {
    await connection.beginTransaction();
    const [[order]] = await connection.query(
      "SELECT order_status,payment_method,payment_status,payment_expires_at FROM orders WHERE order_id=? FOR UPDATE",
      [req.params.orderId],
    );
    if (!order) throw new HttpError(404, "Pesanan tidak ditemukan.");
    let allowed = false;
    let markVerified = false;
    if (status === "PREPARING") {
      allowed = order.order_status === "PENDING_CONFIRMATION" && (
        order.payment_method === "COD" ||
        (["QRIS", "TRANSFER"].includes(order.payment_method) &&
          order.payment_status === "AWAITING_VERIFICATION" &&
          (!order.payment_expires_at || new Date(order.payment_expires_at) > new Date()))
      );
      markVerified = order.payment_method !== "COD";
    } else {
      allowed = ["PENDING_CONFIRMATION", "PREPARING"].includes(order.order_status);
    }
    if (!allowed) throw new HttpError(409, "Pesanan tidak dapat berpindah ke status tersebut.");
    await connection.query(
      `UPDATE orders SET order_status=?,
         payment_status=CASE WHEN ? THEN 'VERIFIED' ELSE payment_status END
        WHERE order_id=?`,
      [status, markVerified, req.params.orderId],
    );
    if (status === "CANCELLED") {
      const [items] = await connection.query("SELECT item_id,quantity FROM order_items WHERE order_id=?", [req.params.orderId]);
      for (const item of items) {
        await connection.query("UPDATE menu_items SET stock=stock+? WHERE item_id=?", [item.quantity, item.item_id]);
      }
      await connection.query("DELETE FROM deliveries WHERE order_id=?", [req.params.orderId]);
    }
    await connection.commit();
    committed = true;
  } finally {
    if (!committed) await connection.rollback();
    connection.release();
  }
  res.json({ order: await getOrderSummary(req.params.orderId) });
}));

api.put("/admin/deliveries/:orderId/assign", requireAuth, requireRole("ADMIN"), asyncRoute(async (req, res) => {
  const courierId = Number(req.body.courierId);
  if (!Number.isInteger(courierId) || courierId < 1) throw new HttpError(400, "Kurir tidak valid.");
  const connection = await pool.getConnection();
  let committed = false;
  try {
    await connection.beginTransaction();
    const [[courier]] = await connection.query(
      "SELECT user_id FROM users WHERE user_id=? AND role='COURIER' AND is_active=1",
      [courierId],
    );
    if (!courier) throw new HttpError(400, "Akun yang dipilih bukan kurir aktif.");
    const [result] = await connection.query(
      `UPDATE deliveries d JOIN orders o ON o.order_id=d.order_id
          SET d.courier_id=?,d.delivery_status='PICKUP',o.order_status='ON_DELIVERY'
      WHERE d.order_id=? AND d.delivery_status='WAITING_ASSIGNMENT' AND o.order_status='PREPARING'`,
      [courierId, req.params.orderId],
    );
    if (!result.affectedRows) throw new HttpError(409, "Pesanan belum diproses atau pengantaran tidak tersedia untuk ditugaskan.");
    await connection.commit();
    committed = true;
  } finally {
    if (!committed) await connection.rollback();
    connection.release();
  }
  res.json({ order: await getOrderSummary(req.params.orderId) });
}));

api.get("/admin/couriers", requireAuth, requireRole("ADMIN"), asyncRoute(async (_req, res) => {
  const [couriers] = await pool.query(
    `SELECT u.user_id,u.full_name,u.phone_number,u.is_active,COUNT(d.delivery_id) AS active_deliveries
       FROM users u
       LEFT JOIN deliveries d ON d.courier_id=u.user_id AND d.delivery_status IN ('PICKUP','ON_DELIVERY')
      WHERE u.role='COURIER'
      GROUP BY u.user_id ORDER BY u.full_name`,
  );
  res.json({ couriers });
}));

api.post("/admin/couriers", requireAuth, requireRole("ADMIN"), asyncRoute(async (req, res) => {
  const fullName = requiredText(req.body.name, "Nama kurir", 100);
  const phone = requiredText(req.body.phone, "Nomor telepon", 15);
  if (!/^[0-9+]{8,15}$/.test(phone)) throw new HttpError(400, "Nomor telepon harus berisi 8–15 digit.");

  if (req.body.password !== undefined && typeof req.body.password !== "string") {
    throw new HttpError(400, "Kata sandi harus berupa teks.");
  }
  const suppliedPassword = req.body.password;
  const password = typeof suppliedPassword === "string" && suppliedPassword.trim()
    ? suppliedPassword
    : "IkanAsap123!";
  if (password.length < 8 || password.length > 72) {
    throw new HttpError(400, "Kata sandi harus terdiri dari 8–72 karakter.");
  }

  const [existing] = await pool.query("SELECT user_id FROM users WHERE phone_number = ?", [phone]);
  if (existing.length) throw new HttpError(409, "Nomor telepon sudah terdaftar.");

  const passwordHash = await bcrypt.hash(password, 12);
  const [result] = await pool.query(
    "INSERT INTO users (full_name,phone_number,password_hash,role) VALUES (?,?,?,'COURIER')",
    [fullName, phone, passwordHash],
  );
  res.status(201).json({
    courier: {
      user_id: result.insertId,
      full_name: fullName,
      phone_number: phone,
      is_active: 1,
      active_deliveries: 0,
    },
  });
}));

api.post("/admin/menu", requireAuth, requireRole("ADMIN"), asyncRoute(async (req, res) => {
  const itemName = requiredText(req.body.itemName, "Nama produk", 100);
  const description = typeof req.body.description === "string" ? req.body.description.trim().slice(0, 500) : "";
  const category = typeof req.body.category === "string" && req.body.category.trim()
    ? req.body.category.trim().slice(0, 60) : "Ikan Asap";
  const price = Number(req.body.price);
  const costPrice = req.body.costPrice === undefined ? price * 0.6 : Number(req.body.costPrice);
  const stock = Number(req.body.stock);
  const imageUrl = typeof req.body.imageUrl === "string" ? req.body.imageUrl.trim().slice(0, 2048) : "";
  if (!Number.isFinite(price) || price < 0 || !Number.isFinite(costPrice) || costPrice < 0 ||
      !Number.isInteger(stock) || stock < 0) {
    throw new HttpError(400, "Harga jual, harga modal, dan stok tidak valid.");
  }
  const [result] = await pool.query(
    `INSERT INTO menu_items (outlet_id,item_name,description,category,price,cost_price,stock,image_url,is_available)
     VALUES (?,?,?,?,?,?,?,?,1)`,
    [demoOutletId, itemName, description, category, price, costPrice, stock, imageUrl],
  );
  const [[item]] = await pool.query("SELECT * FROM menu_items WHERE item_id=?", [result.insertId]);
  res.status(201).json({ item });
}));

api.patch("/admin/menu/:itemId", requireAuth, requireRole("ADMIN"), asyncRoute(async (req, res) => {
  const [[existing]] = await pool.query(
    "SELECT * FROM menu_items WHERE item_id=? AND outlet_id=?",
    [req.params.itemId, demoOutletId],
  );
  if (!existing) throw new HttpError(404, "Produk tidak ditemukan.");
  const itemName = req.body.itemName === undefined ? existing.item_name : requiredText(req.body.itemName, "Nama produk", 100);
  const description = req.body.description === undefined ? existing.description : String(req.body.description).trim().slice(0, 500);
  const category = req.body.category === undefined ? existing.category : requiredText(req.body.category, "Kategori", 60);
  const imageUrl = req.body.imageUrl === undefined ? existing.image_url : String(req.body.imageUrl).trim().slice(0, 2048);
  const price = req.body.price === undefined ? Number(existing.price) : Number(req.body.price);
  const costPrice = req.body.costPrice === undefined ? Number(existing.cost_price) : Number(req.body.costPrice);
  const stock = req.body.stock === undefined ? Number(existing.stock) : Number(req.body.stock);
  const isAvailable = req.body.isAvailable === undefined ? Number(existing.is_available) : Number(req.body.isAvailable !== false);
  if (!Number.isFinite(price) || price < 0 || !Number.isFinite(costPrice) || costPrice < 0 ||
      !Number.isInteger(stock) || stock < 0) {
    throw new HttpError(400, "Harga jual, harga modal, dan stok tidak valid.");
  }
  await pool.query(
    `UPDATE menu_items SET item_name=?,description=?,category=?,price=?,cost_price=?,stock=?,image_url=?,is_available=?
      WHERE item_id=? AND outlet_id=?`,
    [itemName, description, category, price, costPrice, stock, imageUrl, isAvailable, req.params.itemId, demoOutletId],
  );
  const [[item]] = await pool.query("SELECT * FROM menu_items WHERE item_id=?", [req.params.itemId]);
  res.json({ item });
}));

api.delete("/admin/menu/:itemId", requireAuth, requireRole("ADMIN"), asyncRoute(async (req, res) => {
  const [result] = await pool.query(
    "UPDATE menu_items SET is_available=0 WHERE item_id=? AND outlet_id=?",
    [req.params.itemId, demoOutletId],
  );
  if (!result.affectedRows) throw new HttpError(404, "Produk tidak ditemukan.");
  res.status(204).end();
}));

api.patch("/admin/outlet/status", requireAuth, requireRole("ADMIN"), asyncRoute(async (req, res) => {
  if (typeof req.body.isOpen !== "boolean") throw new HttpError(400, "Status outlet harus berupa buka atau tutup.");
  const [[outlet]] = await pool.query("SELECT outlet_id FROM outlets WHERE outlet_id=?", [demoOutletId]);
  if (!outlet) throw new HttpError(404, "Outlet tidak ditemukan.");
  await pool.query("UPDATE outlets SET is_open=? WHERE outlet_id=?", [req.body.isOpen, demoOutletId]);
  res.json({ is_open: req.body.isOpen });
}));

api.get("/admin/reports", requireAuth, requireRole("ADMIN"), asyncRoute(async (req, res) => {
  const { from, to } = req.query;
  const validDate = (value) => typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
  if (!validDate(from) || !validDate(to) || from > to) {
    throw new HttpError(400, "Rentang tanggal laporan tidak valid.");
  }
  const dateParams = [from, to];
  const validOrders = `o.created_at >= ? AND o.created_at < DATE_ADD(?, INTERVAL 1 DAY) AND o.order_status <> 'CANCELLED'`;
  const [[summary]] = await pool.query(
    `SELECT COALESCE(SUM(oi.quantity),0) AS total_sold,
            COALESCE(SUM(oi.line_total),0) AS menu_revenue,
            COALESCE(SUM(oi.cost_price*oi.quantity),0) AS total_cost,
            COALESCE(SUM(oi.line_total-oi.cost_price*oi.quantity),0) AS net_profit
       FROM orders o JOIN order_items oi ON oi.order_id=o.order_id
      WHERE ${validOrders}`,
    dateParams,
  );
  const [[revenue]] = await pool.query(
    `SELECT COALESCE(SUM(o.total_amount),0) AS total_revenue
       FROM orders o WHERE ${validOrders}`,
    dateParams,
  );
  const [cash] = await pool.query(
    `SELECT o.payment_method,COALESCE(SUM(o.total_amount),0) AS amount
       FROM orders o WHERE ${validOrders} AND o.payment_status='VERIFIED'
      GROUP BY o.payment_method`,
    dateParams,
  );
  const [items] = await pool.query(
    `SELECT oi.item_id,oi.item_name,SUM(oi.quantity) AS quantity,
            ROUND(SUM(oi.line_total)/SUM(oi.quantity),0) AS unit_price,
            ROUND(SUM(oi.cost_price*oi.quantity)/SUM(oi.quantity),0) AS cost_price,
            SUM(oi.line_total) AS revenue,
            SUM(oi.line_total-oi.cost_price*oi.quantity) AS profit
       FROM orders o JOIN order_items oi ON oi.order_id=o.order_id
      WHERE ${validOrders}
      GROUP BY oi.item_id,oi.item_name ORDER BY revenue DESC`,
    dateParams,
  );
  const [orderRows] = await pool.query(
    `SELECT o.order_id FROM orders o
      WHERE ${validOrders} ORDER BY o.created_at DESC,o.order_id DESC`,
    dateParams,
  );
  const orders = await Promise.all(orderRows.map(({ order_id: orderId }) => getOrderSummary(orderId)));
  res.json({ from, to, summary: { ...summary, ...revenue }, cash, items, orders });
}));

api.put("/admin/outlet", requireAuth, requireRole("ADMIN"), asyncRoute(async (req, res) => {
  const { outletName, phoneNumber, lat, lng, coverage } = req.body;
  const name = requiredText(outletName, "Nama outlet", 100);
  const phone = requiredText(phoneNumber, "Nomor telepon outlet", 15);
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!validCoordinate(latitude, longitude)) throw new HttpError(400, "Koordinat outlet tidak valid.");
  if (!Array.isArray(coverage) || coverage.length < 3 || coverage.length > 100) {
    throw new HttpError(400, "Zona cakupan harus memiliki setidaknya tiga titik.");
  }
  const points = coverage.map((point) => {
    const pointLng = Number(point.lng);
    const pointLat = Number(point.lat);
    if (!validCoordinate(pointLat, pointLng)) throw new HttpError(400, "Koordinat zona cakupan tidak valid.");
    return `${pointLng} ${pointLat}`;
  });
  if (points[0] !== points[points.length - 1]) points.push(points[0]);
  if (points.length < 4) throw new HttpError(400, "Zona cakupan tidak valid.");
  const polygonWkt = `POLYGON((${points.join(",")}))`;
  const [[validity]] = await pool.query(
    `SELECT ST_IsValid(ST_GeomFromText(?,4326,'axis-order=long-lat')) AS valid`,
    [polygonWkt],
  );
  if (!validity?.valid) throw new HttpError(400, "Poligon zona layanan tidak valid atau menyilang dirinya sendiri.");
  await pool.query(
    `UPDATE outlets SET outlet_name=?,phone_number=?,
       location=ST_GeomFromText(?,4326,'axis-order=long-lat'),
       coverage_area=ST_GeomFromText(?,4326,'axis-order=long-lat')
       WHERE outlet_id=?`,
    [name, phone, `POINT(${longitude} ${latitude})`, polygonWkt, demoOutletId],
  );
  res.json({ ok: true });
}));

api.get("/courier/deliveries", requireAuth, requireRole("COURIER"), asyncRoute(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT d.delivery_id,o.order_id,o.delivery_address,o.delivery_note,o.delivery_maps_url,
            o.total_amount,o.payment_method,o.payment_status,d.distance_km,d.delivery_fee,
            d.delivery_status,d.route_geojson,ST_AsText(o.delivery_location,'axis-order=long-lat') AS location_wkt,
            u.full_name AS customer_name,u.phone_number AS customer_phone
       FROM deliveries d JOIN orders o ON o.order_id=d.order_id
       JOIN users u ON u.user_id=o.user_id
      WHERE d.courier_id=? AND d.delivery_status <> 'DELIVERED'
      ORDER BY o.created_at`,
    [req.user.sub],
  );
  res.json({ deliveries: rows });
}));

api.patch("/courier/deliveries/:deliveryId/status", requireAuth, requireRole("COURIER"), asyncRoute(async (req, res) => {
  const nextStatus = req.body.status;
  const transitions = { PICKUP: "ON_DELIVERY", ON_DELIVERY: "DELIVERED" };
  if (!transitions[nextStatus]) throw new HttpError(400, "Status pengantaran tidak valid.");
  const connection = await pool.getConnection();
  let committed = false;
  try {
    await connection.beginTransaction();
    const [[delivery]] = await connection.query(
      `SELECT d.delivery_id,d.delivery_status FROM deliveries d
        WHERE d.delivery_id=? AND d.courier_id=? FOR UPDATE`,
      [req.params.deliveryId, req.user.sub],
    );
    if (!delivery || delivery.delivery_status !== nextStatus) {
      throw new HttpError(409, "Status berubah atau pengantaran bukan tugas Anda.");
    }
    const [[order]] = await connection.query(
      "SELECT order_status FROM orders WHERE order_id=(SELECT order_id FROM deliveries WHERE delivery_id=?) FOR UPDATE",
      [req.params.deliveryId],
    );
    if (!order || order.order_status !== "ON_DELIVERY") {
      throw new HttpError(409, "Pesanan tidak berada dalam tahap pengantaran.");
    }
    const [result] = await connection.query(
      `UPDATE deliveries SET delivery_status=?
        WHERE delivery_id=? AND courier_id=? AND delivery_status=?`,
      [transitions[nextStatus], req.params.deliveryId, req.user.sub, nextStatus],
    );
    if (!result.affectedRows) throw new HttpError(409, "Status berubah atau pengantaran bukan tugas Anda.");
    await connection.query(
      `UPDATE orders o JOIN deliveries d ON d.order_id=o.order_id
          SET o.order_status=?,
              o.payment_status=CASE WHEN ?='DELIVERED' AND o.payment_method='COD' THEN 'VERIFIED' ELSE o.payment_status END
        WHERE d.delivery_id=?`,
      [transitions[nextStatus] === "DELIVERED" ? "COMPLETED" : "ON_DELIVERY", transitions[nextStatus], req.params.deliveryId],
    );
    await connection.commit();
    committed = true;
  } finally {
    if (!committed) await connection.rollback();
    connection.release();
  }
  res.json({ ok: true, status: transitions[nextStatus] });
}));

app.use("/api", api);
app.use((error, _req, res, _next) => {
  if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
  if (error.code === "ER_DUP_ENTRY") return res.status(409).json({ error: "Data tersebut sudah terdaftar." });
  if (error.code === "ER_DATA_TOO_LONG" || error.code === "ER_CHECK_CONSTRAINT_VIOLATED" ||
      error.code === "ER_GIS_INVALID_DATA" || error.code === "ER_GIS_INVALID" ||
      error.code === "ER_SRS_NOT_FOUND") {
    return res.status(400).json({ error: "Nilai yang dikirim tidak memenuhi batas data." });
  }
  console.error(error);
  return res.status(500).json({ error: "Terjadi kesalahan pada server." });
});

async function start() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET wajib diatur dan memiliki sedikitnya 32 karakter.");
  }
  await pool.query("SELECT 1");
  app.listen(port, () => console.log(`Ikan Asap API listening at http://localhost:${port}`));
}

start().catch((error) => {
  console.error("API startup failed:", error.message);
  process.exitCode = 1;
});
