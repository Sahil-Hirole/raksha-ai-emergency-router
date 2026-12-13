import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Coordinates, RankedHospital } from '../lib/types.ts';

interface LeafletRouteMapProps {
  userCoords: Coordinates;
  rankedHospitals: RankedHospital[];
  selectedHospitalId: string;
  routeGeometry?: [number, number][] | null;
  isRouting?: boolean;
  onSelectHospital: (hospitalId: string) => void;
}

export const LeafletRouteMap: React.FC<LeafletRouteMapProps> = ({
  userCoords,
  rankedHospitals,
  selectedHospitalId,
  routeGeometry,
  isRouting = false,
  onSelectHospital,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [userCoords.lat, userCoords.lng],
      zoom: 13,
      zoomControl: true,
      attributionControl: false,
      zoomAnimation: false,
    });

    // OpenStreetMap tile layer (no API key required)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = layerGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Update markers and OSRM route line when selection, hospitals, or route geometry change
  useEffect(() => {
    const map = mapRef.current;
    const layerGroup = layerGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();

    const boundsPoints: L.LatLngExpression[] = [[userCoords.lat, userCoords.lng]];

    // Patient GPS marker
    const patientMarker = L.circleMarker([userCoords.lat, userCoords.lng], {
      radius: 8,
      color: '#FFFFFF',
      weight: 3,
      fillColor: '#0F172A',
      fillOpacity: 1,
    });
    patientMarker.bindTooltip('You', {
      permanent: true,
      direction: 'bottom',
      offset: [0, 8],
    });
    patientMarker.addTo(layerGroup);

    const selected =
      rankedHospitals.find((r) => r.hospital.id === selectedHospitalId) ??
      rankedHospitals[0];

    const hasOsrmRoute = Array.isArray(routeGeometry) && routeGeometry.length >= 2;

    // Draw OSRM road route polyline (or dashed fallback while loading / on error)
    if (selected) {
      if (hasOsrmRoute && routeGeometry) {
        L.polyline(routeGeometry, {
          color: '#FFFFFF',
          weight: 7,
          opacity: 0.75,
        }).addTo(layerGroup);
        L.polyline(routeGeometry, {
          color: '#E11D48',
          weight: 4.5,
          opacity: 0.95,
        }).addTo(layerGroup);
        routeGeometry.forEach((pt) => boundsPoints.push(pt));
      } else {
        const fallbackCoords: L.LatLngExpression[] = [
          [userCoords.lat, userCoords.lng],
          [selected.hospital.lat, selected.hospital.lng],
        ];
        L.polyline(fallbackCoords, {
          color: '#E11D48',
          weight: 4,
          opacity: 0.85,
          dashArray: '8 6',
        }).addTo(layerGroup);
      }
    }

    // Draw top 3 ranked hospitals
    rankedHospitals.slice(0, 3).forEach((item, index) => {
      const isSelected = selected?.hospital.id === item.hospital.id;
      boundsPoints.push([item.hospital.lat, item.hospital.lng]);

      const marker = L.circleMarker([item.hospital.lat, item.hospital.lng], {
        radius: isSelected ? 9 : 7,
        color: '#FFFFFF',
        weight: 2.5,
        fillColor: isSelected ? '#E11D48' : '#059669',
        fillOpacity: 1,
      });

      marker.bindTooltip(
        `#${index + 1} ${item.hospital.name.split(' ')[0]} (${item.eta_minutes}m)`,
        {
          permanent: true,
          direction: 'top',
          offset: [0, -8],
        },
      );
      marker.on('click', () => onSelectHospital(item.hospital.id));
      marker.addTo(layerGroup);
    });

    if (boundsPoints.length > 1) {
      map.fitBounds(L.latLngBounds(boundsPoints), {
        padding: [34, 34],
        maxZoom: 14,
        animate: false,
      });
    }
  }, [userCoords, rankedHospitals, selectedHospitalId, routeGeometry, onSelectHospital]);

  const hasOsrmRoute = Array.isArray(routeGeometry) && routeGeometry.length >= 2;

  return (
    <div
      className="rounded-2xl border border-slate-200 overflow-hidden bg-[#E2E8F0]"
      data-testid="leaflet-map-container"
    >
      <div
        ref={containerRef}
        className="w-full h-56"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(15,23,42,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.06) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />
      <div className="px-3 py-2 bg-white border-t border-slate-200 flex items-center justify-between gap-2 text-[11px] text-slate-600">
        <span>
          {isRouting
            ? 'Calculating OSRM road route...'
            : hasOsrmRoute
              ? 'OpenStreetMap · OSRM Road Route'
              : 'OpenStreetMap · Direct Route Preview'}
        </span>
        <span className="font-mono tabular-nums">
          {userCoords.lat.toFixed(4)}, {userCoords.lng.toFixed(4)}
        </span>
      </div>
    </div>
  );
};
