import { LatLng, TariffConfig } from '../types';

export const LOCAL_FLAT_DISTANCE_KM = 1.5;
export const LOCAL_FLAT_FEE = 3000;

export const DUSUN_TUING_CENTER: LatLng = { lat: -1.6200, lng: 106.0710 };
export const DUSUN_TUING_OUTLET: LatLng = { lat: -1.6175, lng: 106.0745 };
export const DUSUN_TUING_DEFAULT_CUSTOMER: LatLng = {
  lat: -1.6245,
  lng: 106.0665,
};

export const DUSUN_TUING_COVERAGE_POLYGON: LatLng[] = [
  { lat: -1.6130, lng: 106.0765 },
  { lat: -1.6140, lng: 106.0580 },
  { lat: -1.6360, lng: 106.0560 },
  { lat: -1.6370, lng: 106.0730 },
  { lat: -1.6230, lng: 106.0770 },
];

/**
 * Ray-casting point-in-polygon algorithm for geospatial coverage validation.
 */
export function isPointInPolygon(point: LatLng, polygon: LatLng[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  const x = point.lng;
  const y = point.lat;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].lng;
    const yi = polygon[i].lat;
    const xj = polygon[j].lng;
    const yj = polygon[j].lat;

    const intersect =
      yi > y !== yj > y &&
      x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }

  return inside;
}

/**
 * Haversine distance in kilometers multiplied by a coastal road winding factor (1.28x)
 * to approximate real route distance along Dusun Tuing village roads.
 */
export function calculateRouteDistanceKm(from: LatLng, to: LatLng): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(from.lat)) *
      Math.cos(toRad(to.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const straightKm = R * c;
  const roadDistance = straightKm * 1.28;
  return Math.max(0.2, Math.round(roadDistance * 10) / 10);
}

/**
 * Returns true when distance qualifies for flat local rate within 1.5 km of Outlet Dusun Tuing.
 */
export function isLocalFlatRate(distanceKm: number): boolean {
  return distanceKm <= LOCAL_FLAT_DISTANCE_KM;
}

/**
 * Computes delivery fee:
 * - <= 1.5 km: flat Rp3.000 ("Tarif Dekat Dusun Tuing")
 * - > 1.5 km: baseFare + distanceKm * perKmRate rounded to nearest Rp500
 */
export function calculateDeliveryFee(
  distanceKm: number,
  tariff: TariffConfig
): number {
  if (isLocalFlatRate(distanceKm)) {
    return LOCAL_FLAT_FEE;
  }
  const raw = tariff.baseFare + distanceKm * tariff.perKmRate;
  return Math.round(raw / 500) * 500;
}

export function formatIDR(amount: number): string {
  return `Rp${new Intl.NumberFormat('id-ID').format(Math.round(amount))}`;
}

export function formatDistanceKm(km: number): string {
  return `${km.toFixed(1).replace('.', ',')} km`;
}

export function formatTimeWIB(iso: string): string {
  try {
    const d = new Date(iso);
    return (
      d.toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      }) + ' WIB'
    );
  } catch {
    return '09.00 WIB';
  }
}

export interface TuingLandmark {
  id: string;
  label: string;
  address: string;
  landmark: string;
  coords: LatLng;
}

export const DUSUN_TUING_LANDMARKS: TuingLandmark[] = [
  {
    id: 'permukiman',
    label: 'Permukiman Dusun Tuing',
    address: 'Jl. Dusun Tuing Dalam RT 02, Desa Mapur, Riau Silip',
    landmark: 'Dekat Warung Kopi & Balai Warga Tuing',
    coords: { lat: -1.6245, lng: 106.0665 },
  },
  {
    id: 'masjid',
    label: 'Masjid Al-Ikhlas Tuing',
    address: 'Jl. Raya Desa Mapur - Dusun Tuing RT 03, Riau Silip',
    landmark: 'Sebelah Masjid Al-Ikhlas Dusun Tuing',
    coords: { lat: -1.6215, lng: 106.0705 },
  },
  {
    id: 'selatan',
    label: 'Jl. Poros Selatan Tuing',
    address: 'Jl. Poros Selatan Dusun Tuing RT 04, Desa Mapur',
    landmark: 'Dekat Persimpangan Kebun Lada',
    coords: { lat: -1.6320, lng: 106.0620 },
  },
  {
    id: 'luar-zona',
    label: 'Simpang Riau Silip (Luar Zona)',
    address: 'Jl. Raya Sungailiat - Belinyu Km 24, Riau Silip',
    landmark: 'Pertigaan Pasar Riau Silip (di luar zona antar)',
    coords: { lat: -1.6550, lng: 106.0350 },
  },
];
