import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Minus, Plus } from 'lucide-react';
import { LatLng } from '../types';
import { DUSUN_TUING_CENTER } from '../utils/geo';

export type MapMode = 'street' | 'satellite';

interface CoastalMapProps {
  outletLocation: LatLng;
  coverageArea: LatLng[];
  customerLocation?: LatLng;
  onCustomerLocationChange?: (coords: LatLng) => void;
  onOutletLocationChange?: (coords: LatLng) => void;
  interactiveCustomerPin?: boolean;
  interactiveOutletPin?: boolean;
  showRouteLine?: boolean;
  isInZone?: boolean;
  heightClass?: string;
  zoom?: number;
  center?: LatLng;
}

/**
 * Custom offline-resilient Leaflet GridLayer drawing the mainland coast of
 * Dusun Tuing (Desa Mapur, Riau Silip, Bangka) strictly east of ~106.1115 as sea
 * and west as mainland, used only as an underlayer if external OSM/Esri tiles fail.
 */
function createDusunTuingCoastalFallbackLayer(mode: MapMode): L.GridLayer {
  const CoastalLayer = L.GridLayer.extend({
    createTile(coords: L.Coords) {
      const tile = document.createElement('canvas');
      const size = this.getTileSize();
      tile.width = size.x;
      tile.height = size.y;
      const ctx = tile.getContext('2d');
      if (!ctx) return tile;

      const n = Math.pow(2, coords.z);
      const pixelToLngLat = (px: number, py: number) => {
        const x = (coords.x * size.x + px) / (size.x * n);
        const y = (coords.y * size.y + py) / (size.y * n);
        const lng = x * 360 - 180;
        const latRad = Math.atan(Math.sinh(Math.PI * (1 - 2 * y)));
        const lat = (latRad * 180) / Math.PI;
        return { lat, lng };
      };

      const step = 8;
      for (let py = 0; py < size.y; py += step) {
        for (let px = 0; px < size.x; px += step) {
          const { lat, lng } = pixelToLngLat(px + step / 2, py + step / 2);
          // Coastline of Dusun Tuing (Desa Mapur) sits strictly east of ~106.0775
          const coastLng =
            106.0778 +
            0.0018 * Math.sin((lat + 1.620) * 160) -
            (lat + 1.620) * 0.22;
          const isSea = lng > coastLng;
          if (mode === 'satellite') {
            ctx.fillStyle = isSea ? '#103452' : '#2E4A36';
          } else {
            ctx.fillStyle = isSea ? '#D8EBF7' : '#F3EFE4';
          }
          ctx.fillRect(px, py, step, step);
        }
      }

      // Main Dusun Tuing village road running inland from coastal pier
      ctx.strokeStyle =
        mode === 'satellite' ? 'rgba(255,255,255,0.45)' : '#FFFFFF';
      ctx.lineWidth = 3;
      ctx.beginPath();
      let started = false;
      for (let py = 0; py <= size.y; py += 6) {
        const sample = pixelToLngLat(size.x / 2, py);
        const roadLng =
          106.0700 +
          0.002 * Math.sin((sample.lat + 1.620) * 120) -
          (sample.lat + 1.620) * 0.18;
        const xNorm = ((roadLng + 180) / 360) * n - coords.x;
        const px = xNorm * size.x;
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.stroke();

      return tile;
    },
  });

  return new (CoastalLayer as unknown as { new (opts?: L.GridLayerOptions): L.GridLayer })({
    zIndex: 1,
  });
}

export const CoastalMap: React.FC<CoastalMapProps> = ({
  outletLocation,
  coverageArea,
  customerLocation,
  onCustomerLocationChange,
  onOutletLocationChange,
  interactiveCustomerPin = false,
  interactiveOutletPin = false,
  showRouteLine = true,
  isInZone = true,
  heightClass = 'h-72',
  zoom = 15,
  center = DUSUN_TUING_CENTER,
}) => {
  const [mapMode, setMapMode] = useState<MapMode>('street');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const fallbackLayerRef = useRef<L.GridLayer | null>(null);
  const baseTileLayerRef = useRef<L.TileLayer | null>(null);
  const labelTileLayerRef = useRef<L.TileLayer | null>(null);

  const polygonLayerRef = useRef<L.Polygon | null>(null);
  const outletMarkerRef = useRef<L.Marker | null>(null);
  const customerMarkerRef = useRef<L.Marker | null>(null);
  const routeLineRef = useRef<L.Polyline | null>(null);

  const onCustomerChangeRef = useRef(onCustomerLocationChange);
  onCustomerChangeRef.current = onCustomerLocationChange;

  const onOutletChangeRef = useRef(onOutletLocationChange);
  onOutletChangeRef.current = onOutletLocationChange;

  // Initialize genuine Leaflet map centered at Dusun Tuing mainland [-1.6130, 106.1020]
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [center.lat, center.lng],
      zoom,
      zoomControl: false,
      attributionControl: true,
    });

    map.attributionControl.setPrefix(false);

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (interactiveCustomerPin && onCustomerChangeRef.current) {
        onCustomerChangeRef.current({
          lat: Number(e.latlng.lat.toFixed(5)),
          lng: Number(e.latlng.lng.toFixed(5)),
        });
      }
    });

    mapRef.current = map;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      fallbackLayerRef.current = null;
      baseTileLayerRef.current = null;
      labelTileLayerRef.current = null;
      polygonLayerRef.current = null;
      outletMarkerRef.current = null;
      customerMarkerRef.current = null;
      routeLineRef.current = null;
    };
  }, []);

  // Switch between real OpenStreetMap Street ("Peta") and Esri World Imagery ("Satelit")
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (fallbackLayerRef.current) {
      fallbackLayerRef.current.remove();
      fallbackLayerRef.current = null;
    }
    if (baseTileLayerRef.current) {
      baseTileLayerRef.current.remove();
      baseTileLayerRef.current = null;
    }
    if (labelTileLayerRef.current) {
      labelTileLayerRef.current.remove();
      labelTileLayerRef.current = null;
    }

    const fallbackLayer = createDusunTuingCoastalFallbackLayer(mapMode);
    fallbackLayer.addTo(map);
    fallbackLayerRef.current = fallbackLayer;

    if (mapMode === 'satellite') {
      const satLayer = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 19,
          minZoom: 11,
          zIndex: 2,
          attribution: 'Tiles © Esri World Imagery',
        }
      );
      satLayer.on('tileerror', (err: L.TileErrorEvent) => {
        if (err.tile) err.tile.style.opacity = '0';
      });
      satLayer.addTo(map);
      baseTileLayerRef.current = satLayer;

      const refLabels = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 19,
          minZoom: 11,
          zIndex: 3,
        }
      );
      refLabels.on('tileerror', (err: L.TileErrorEvent) => {
        if (err.tile) err.tile.style.opacity = '0';
      });
      refLabels.addTo(map);
      labelTileLayerRef.current = refLabels;
    } else {
      const osmLayer = L.tileLayer(
        'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        {
          maxZoom: 19,
          minZoom: 11,
          zIndex: 2,
          attribution: '© OpenStreetMap contributors',
        }
      );
      osmLayer.on('tileerror', (err: L.TileErrorEvent) => {
        if (err.tile) err.tile.style.opacity = '0';
      });
      osmLayer.addTo(map);
      baseTileLayerRef.current = osmLayer;
    }
  }, [mapMode]);

  // Sync coverage polygon, Outlet Dusun Tuing pin, Titik Antar pin, and route line
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const polyLatLngs = coverageArea.map(
      (p) => [p.lat, p.lng] as [number, number]
    );
    if (polygonLayerRef.current) {
      polygonLayerRef.current.setLatLngs(polyLatLngs);
    } else {
      polygonLayerRef.current = L.polygon(polyLatLngs, {
        color: '#16A34A',
        weight: 2.5,
        dashArray: '6 4',
        fillColor: '#22C55E',
        fillOpacity: 0.18,
      }).addTo(map);
    }

    // Outlet Dusun Tuing Marker (dark navy badge anchored cleanly above pin dot)
    const outletIcon = L.divIcon({
      className: 'nusa-marker-reset',
      iconSize: [148, 38],
      iconAnchor: [74, 38],
      popupAnchor: [0, -36],
      html: `
        <div style="display:flex;flex-direction:column;align-items:center;">
          <div style="display:inline-flex;align-items:center;gap:6px;background:#0B1F3A;color:#FFFFFF;padding:4px 10px;border-radius:8px;border:2px solid #D97706;box-shadow:0 4px 12px rgba(11,31,58,0.35);font-size:11px;font-weight:700;white-space:nowrap;">
            <span style="width:7px;height:7px;border-radius:9999px;background:#F59E0B;display:inline-block;"></span>
            <span>Outlet Dusun Tuing</span>
          </div>
          <div style="width:2px;height:6px;background:#0B1F3A;"></div>
          <div style="width:8px;height:8px;border-radius:9999px;background:#D97706;border:2px solid #FFFFFF;margin-top:-2px;"></div>
        </div>
      `,
    });

    const outletPopupHtml = `
      <div style="font-family:sans-serif;font-size:12px;line-height:1.4;">
        <strong style="color:#0B1F3A;">Outlet Dusun Tuing</strong><br/>
        <span>Dapur Utama Nusa Pesisir</span><br/>
        <span style="font-family:monospace;color:#64748B;">${outletLocation.lat.toFixed(4)}, ${outletLocation.lng.toFixed(4)}</span>
      </div>
    `;

    if (outletMarkerRef.current) {
      outletMarkerRef.current.setLatLng([
        outletLocation.lat,
        outletLocation.lng,
      ]);
      outletMarkerRef.current.setIcon(outletIcon);
      outletMarkerRef.current.setPopupContent(outletPopupHtml);
    } else {
      const marker = L.marker([outletLocation.lat, outletLocation.lng], {
        icon: outletIcon,
        draggable: interactiveOutletPin,
      })
        .bindPopup(outletPopupHtml)
        .addTo(map);

      if (interactiveOutletPin) {
        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          onOutletChangeRef.current?.({
            lat: Number(pos.lat.toFixed(5)),
            lng: Number(pos.lng.toFixed(5)),
          });
        });
      }
      outletMarkerRef.current = marker;
    }

    // Customer "Titik Antar" Marker (amber/red label badge rendered BELOW its pin dot)
    if (customerLocation) {
      const pinColor = isInZone ? '#D97706' : '#DC2626';
      const pinLabel = isInZone ? 'Titik Antar' : 'Di Luar Zona';
      const customerIcon = L.divIcon({
        className: 'nusa-marker-reset',
        iconSize: [116, 40],
        iconAnchor: [58, 4],
        popupAnchor: [0, 6],
        html: `
          <div style="display:flex;flex-direction:column;align-items:center;">
            <div style="width:9px;height:9px;border-radius:9999px;background:${pinColor};border:2px solid #FFFFFF;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>
            <div style="width:2px;height:6px;background:${pinColor};margin-top:-1px;"></div>
            <div style="display:inline-flex;align-items:center;gap:6px;background:${pinColor};color:#FFFFFF;padding:4px 10px;border-radius:8px;border:2px solid #FFFFFF;box-shadow:0 4px 12px rgba(0,0,0,0.3);font-size:11px;font-weight:700;white-space:nowrap;">
              <span style="width:6px;height:6px;border-radius:9999px;background:#FFFFFF;display:inline-block;"></span>
              <span>${pinLabel}</span>
            </div>
          </div>
        `,
      });

      const customerPopupHtml = `
        <div style="font-family:sans-serif;font-size:12px;line-height:1.4;">
          <strong style="color:${pinColor};">${pinLabel}</strong><br/>
          <span style="font-family:monospace;color:#64748B;">${customerLocation.lat.toFixed(4)}, ${customerLocation.lng.toFixed(4)}</span>
        </div>
      `;

      if (customerMarkerRef.current) {
        customerMarkerRef.current.setLatLng([
          customerLocation.lat,
          customerLocation.lng,
        ]);
        customerMarkerRef.current.setIcon(customerIcon);
        customerMarkerRef.current.setPopupContent(customerPopupHtml);
      } else {
        const cMarker = L.marker(
          [customerLocation.lat, customerLocation.lng],
          {
            icon: customerIcon,
            draggable: interactiveCustomerPin,
          }
        )
          .bindPopup(customerPopupHtml)
          .addTo(map);

        if (interactiveCustomerPin) {
          cMarker.on('dragend', () => {
            const pos = cMarker.getLatLng();
            onCustomerChangeRef.current?.({
              lat: Number(pos.lat.toFixed(5)),
              lng: Number(pos.lng.toFixed(5)),
            });
          });
        }
        customerMarkerRef.current = cMarker;
      }

      if (showRouteLine) {
        const midLat = (outletLocation.lat + customerLocation.lat) / 2 - 0.0005;
        const midLng = (outletLocation.lng + customerLocation.lng) / 2 - 0.0006;
        const routeCoords: [number, number][] = [
          [outletLocation.lat, outletLocation.lng],
          [midLat, midLng],
          [customerLocation.lat, customerLocation.lng],
        ];
        if (routeLineRef.current) {
          routeLineRef.current.setLatLngs(routeCoords);
          routeLineRef.current.setStyle({
            color: isInZone
              ? mapMode === 'satellite'
                ? '#F59E0B'
                : '#0B1F3A'
              : '#DC2626',
          });
        } else {
          routeLineRef.current = L.polyline(routeCoords, {
            color: isInZone
              ? mapMode === 'satellite'
                ? '#F59E0B'
                : '#0B1F3A'
              : '#DC2626',
            weight: 3,
            dashArray: '6 6',
            opacity: 0.9,
          }).addTo(map);
        }
      } else if (routeLineRef.current) {
        routeLineRef.current.remove();
        routeLineRef.current = null;
      }
    } else {
      if (customerMarkerRef.current) {
        customerMarkerRef.current.remove();
        customerMarkerRef.current = null;
      }
      if (routeLineRef.current) {
        routeLineRef.current.remove();
        routeLineRef.current = null;
      }
    }
  }, [
    outletLocation,
    coverageArea,
    customerLocation,
    interactiveCustomerPin,
    interactiveOutletPin,
    showRouteLine,
    isInZone,
    mapMode,
  ]);

  const handleZoomIn = () => mapRef.current?.zoomIn();
  const handleZoomOut = () => mapRef.current?.zoomOut();

  return (
    <div className="relative w-full overflow-hidden rounded-lg border border-slate-200 bg-[#D8EBF7]">
      <div ref={containerRef} className={`w-full ${heightClass}`} />

      {/* Top-Left Layer Switcher: Peta | Satelit */}
      <div className="absolute top-2.5 left-2.5 z-[25] inline-flex items-center rounded-lg border border-slate-300 bg-white/95 p-0.5 shadow-md backdrop-blur-xs">
        <button
          type="button"
          onClick={() => setMapMode('street')}
          className={`rounded-md px-2.5 py-1 text-xs font-bold transition-colors whitespace-nowrap ${
            mapMode === 'street'
              ? 'bg-[#0B1F3A] text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          Peta
        </button>
        <button
          type="button"
          onClick={() => setMapMode('satellite')}
          className={`rounded-md px-2.5 py-1 text-xs font-bold transition-colors whitespace-nowrap ${
            mapMode === 'satellite'
              ? 'bg-[#0B1F3A] text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          Satelit
        </button>
      </div>

      {/* Top-Right + / - Zoom Controls */}
      <div className="absolute top-2.5 right-2.5 z-[25] flex flex-col overflow-hidden rounded-lg border border-slate-300 bg-white/95 shadow-md">
        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Perbesar peta"
          className="flex h-7 w-7 items-center justify-center border-b border-slate-200 text-[#0B1F3A] hover:bg-slate-100"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Perkecil peta"
          className="flex h-7 w-7 items-center justify-center text-[#0B1F3A] hover:bg-slate-100"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Bottom-Left Coordinates Readout */}
      <div className="pointer-events-none absolute bottom-2 left-2.5 z-[25] rounded bg-[#0B1F3A]/85 px-2 py-1 font-mono text-[11px] text-white/95 backdrop-blur-xs tabular-nums">
        Dusun Tuing, Desa Mapur · {center.lat.toFixed(4)},{' '}
        {center.lng.toFixed(4)}
      </div>
    </div>
  );
};
