import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Layers, RotateCcw, TrainFront } from 'lucide-react';
import type { MapMetricKey, RailStation } from '../types';

export interface LiveDistrictMetric {
  district: string;
  zone: string;
  n: number;
  dens: number;
  med_p: number;
  comm: number;
  rail: number;
}

interface BangkokMapProps {
  geojson: GeoJSON.FeatureCollection;
  rail: RailStation[];
  districtMetrics: Record<string, LiveDistrictMetric>;
  metric: MapMetricKey;
  selectedDistrict: string;
  onSelectDistrict: (district: string) => void;
}

const PALETTES: Record<MapMetricKey, string[]> = {
  dens: ['#EFF6FF', '#BFDBFE', '#60A5FA', '#2563EB', '#1E3A8A'],
  med_p: ['#FEF9C3', '#FDE047', '#FB923C', '#EA580C', '#991B1B'],
  comm: ['#F0FDFA', '#99F6E4', '#2DD4BF', '#0D9488', '#115E59'],
  n: ['#F1F5F9', '#CBD5E1', '#64748B', '#334155', '#0F172A'],
};

const METRIC_LABELS: Record<MapMetricKey, string> = {
  dens: 'Supply Density (Listings / km²)',
  med_p: 'Median Nightly Price (THB)',
  comm: 'Commercial Share (%)',
  n: 'Active Listings',
};

const RAIL_COLORS: Record<string, string> = {
  BTS: '#16A34A',
  MRT: '#2563EB',
  ARL: '#DC2626',
};

function getColor(val: number, maxVal: number, metric: MapMetricKey): string {
  if (!val || maxVal <= 0) return '#F8FAFC';
  const pal = PALETTES[metric];
  const ratio = Math.min(0.999, Math.max(0, val / maxVal));
  // Gentle sqrt stretch for density & counts so middle districts show rich contrast
  const stretched = metric === 'dens' || metric === 'n' ? Math.pow(ratio, 0.72) : ratio;
  return pal[Math.min(pal.length - 1, Math.floor(stretched * pal.length))];
}

function buildTooltipHtml(m: LiveDistrictMetric | undefined, fallbackName: string): string {
  if (!m) return `<b>${fallbackName}</b>`;
  return `
    <div style="min-width:175px;">
      <div style="font-weight:700;font-size:13px;color:#fff;margin-bottom:2px;">${m.district}</div>
      <div style="font-size:11px;color:#94A3B8;margin-bottom:6px;">${m.zone} · Click to filter</div>
      <div style="display:grid;grid-template-columns:1fr auto;gap:2px 12px;font-size:11.5px;">
        <span style="color:#CBD5E1;">Active Listings</span><b style="color:#fff;">${m.n.toLocaleString()}</b>
        <span style="color:#CBD5E1;">Density</span><b style="color:#38BDF8;">${m.dens.toFixed(1)} / km²</b>
        <span style="color:#CBD5E1;">Median Rate</span><b style="color:#FBBF24;">${m.med_p > 0 ? '฿' + m.med_p.toLocaleString() : 'N/A'}</b>
        <span style="color:#CBD5E1;">Commercial (10+)</span><b style="color:#34D399;">${m.comm.toFixed(1)}%</b>
        <span style="color:#CBD5E1;">Median Rail</span><b style="color:#E2E8F0;">${m.rail.toFixed(2)} km</b>
      </div>
    </div>
  `;
}

export function BangkokMap({
  geojson,
  rail,
  districtMetrics,
  metric,
  selectedDistrict,
  onSelectDistrict,
}: BangkokMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileGroupRef = useRef<L.LayerGroup | null>(null);
  const railGroupRef = useRef<L.LayerGroup | null>(null);
  const polyLayersRef = useRef<Map<string, L.Path>>(new Map());
  const onSelectRef = useRef(onSelectDistrict);
  onSelectRef.current = onSelectDistrict;

  const [basemap, setBasemap] = useState<'street' | 'vector'>('street');
  const [showRail, setShowRail] = useState<boolean>(true);

  // Compute current max value cleanly for legend & color scaling
  const maxVal = Math.max(
    1,
    ...Object.values(districtMetrics).map((m) =>
      metric === 'dens' ? m.dens : metric === 'med_p' ? m.med_p : metric === 'comm' ? m.comm : m.n
    )
  );

  // 1. Initialize Leaflet ONCE on mount (zero teardown on filter change!)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [13.754, 100.562],
      zoom: 11,
      minZoom: 10,
      maxZoom: 16,
      zoomControl: true,
      preferCanvas: false,
    });
    mapRef.current = map;

    const tileGroup = L.layerGroup().addTo(map);
    tileGroupRef.current = tileGroup;

    // 50 Bangkok Districts SVG GeoJSON layer
    const polyMap = new Map<string, L.Path>();
    L.geoJSON(geojson, {
      style: () => ({
        fillColor: '#CBD5E1',
        weight: 1,
        opacity: 1,
        color: '#475569',
        fillOpacity: 0.72,
      }),
      onEachFeature: (feat, layer) => {
        const dName = String(feat.properties?.district_bma ?? '');
        const pathLayer = layer as L.Path;
        polyMap.set(dName, pathLayer);
        pathLayer.bindTooltip(dName, { sticky: true, className: 'bkk-tooltip', direction: 'top', offset: [0, -6] });
        pathLayer.on('click', () => {
          onSelectRef.current(dName);
        });
        pathLayer.on('mouseover', () => {
          pathLayer.setStyle({ weight: 2.4, color: '#0F172A', fillOpacity: 0.88 });
          pathLayer.bringToFront();
        });
        pathLayer.on('mouseout', () => {
          // Restored by React style effect via custom event or stored baseline
          const base = (pathLayer as L.Path & { _baseStyle?: L.PathOptions })._baseStyle;
          if (base) pathLayer.setStyle(base);
        });
      },
    }).addTo(map);
    polyLayersRef.current = polyMap;

    // 119 Core BTS/MRT/ARL Rail Complexes layer
    const railGroup = L.layerGroup().addTo(map);
    for (const st of rail) {
      L.circleMarker([st.lat, st.lon], {
        radius: 3.8,
        fillColor: RAIL_COLORS[st.sys] || '#E05A47',
        color: '#FFFFFF',
        weight: 1.1,
        fillOpacity: 0.96,
      })
        .bindTooltip(
          `<div style="font-weight:700;color:#fff;">${st.name}</div><div style="color:#CBD5E1;font-size:11px;">${st.sys} · ${st.lines}</div>`,
          { className: 'bkk-tooltip', direction: 'top', offset: [0, -4] }
        )
        .addTo(railGroup);
    }
    railGroupRef.current = railGroup;

    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      polyLayersRef.current.clear();
    };
  }, [geojson, rail]);

  // 2. Toggle Online Street Basemap vs Clean Offline Vector Map (instant, zero polygon rebuild)
  useEffect(() => {
    const tg = tileGroupRef.current;
    if (!tg) return;
    tg.clearLayers();
    if (basemap === 'street') {
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        { attribution: '&copy; Esri, OSM · Inside Airbnb Bangkok', maxZoom: 16 }
      ).addTo(tg);
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
        { maxZoom: 16, opacity: 0.72 }
      ).addTo(tg);
    }
  }, [basemap]);

  // 3. Toggle 119 Rail Stations layer smoothly
  useEffect(() => {
    const map = mapRef.current;
    const rg = railGroupRef.current;
    if (!map || !rg) return;
    if (showRail && !map.hasLayer(rg)) rg.addTo(map);
    if (!showRail && map.hasLayer(rg)) map.removeLayer(rg);
  }, [showRail]);

  // 4. In-place <1ms style & tooltip updates whenever filters, metric, or selectedDistrict changes!
  useEffect(() => {
    const hasSelection = selectedDistrict !== 'ALL';
    polyLayersRef.current.forEach((layer, dName) => {
      const m = districtMetrics[dName];
      const val = m
        ? metric === 'dens'
          ? m.dens
          : metric === 'med_p'
          ? m.med_p
          : metric === 'comm'
          ? m.comm
          : m.n
        : 0;
      const isSelected = hasSelection && selectedDistrict === dName;
      const style: L.PathOptions = {
        fillColor: getColor(val, maxVal, metric),
        weight: isSelected ? 2.8 : 0.9,
        color: isSelected ? '#0F766E' : '#475569',
        fillOpacity: hasSelection ? (isSelected ? 0.88 : 0.30) : m && m.n > 0 ? 0.74 : 0.22,
      };
      (layer as L.Path & { _baseStyle?: L.PathOptions })._baseStyle = style;
      layer.setStyle(style);
      if (isSelected) layer.bringToFront();
      layer.setTooltipContent(buildTooltipHtml(m, dName));
    });
  }, [districtMetrics, metric, maxVal, selectedDistrict]);

  const handleResetZoom = () => {
    mapRef.current?.setView([13.754, 100.562], 11, { animate: true });
    if (selectedDistrict !== 'ALL') onSelectDistrict('ALL');
  };

  return (
    <div className="relative h-[520px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      <div ref={containerRef} className="h-full w-full z-0" />

      {/* Top-Right Frosted Map Controls */}
      <div className="absolute top-3 right-3 z-[400] flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/92 p-1.5 shadow-md backdrop-blur-md">
        <button
          onClick={() => setBasemap((b) => (b === 'street' ? 'vector' : 'street'))}
          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
            basemap === 'street'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
          title="Switch between online Esri street basemap and offline vector mode"
        >
          <Layers className="h-3.5 w-3.5" />
          {basemap === 'street' ? 'Street Map' : 'Offline Vector'}
        </button>
        <button
          onClick={() => setShowRail((v) => !v)}
          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
            showRail
              ? 'bg-teal-600 text-white shadow-xs'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          <TrainFront className="h-3.5 w-3.5" />
          119 Rail
        </button>
        <button
          onClick={handleResetZoom}
          className="flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 transition cursor-pointer"
          title="Reset map view and district filter"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Bottom-Left Frosted Legend */}
      <div className="absolute bottom-3 left-3 z-[400] rounded-xl border border-slate-200/90 bg-white/94 px-3 py-2.5 shadow-md backdrop-blur-md">
        <div className="text-[11px] font-bold text-slate-800">{METRIC_LABELS[metric]}</div>
        <div
          className="mt-1.5 h-2.5 w-36 rounded-full"
          style={{ background: `linear-gradient(90deg, ${PALETTES[metric].join(',')})` }}
        />
        <div className="mt-1 flex justify-between text-[10px] font-medium text-slate-500 tabular-nums">
          <span>0</span>
          <span>
            {metric === 'med_p'
              ? `฿${Math.round(maxVal).toLocaleString()}`
              : metric === 'comm'
              ? `${Math.round(maxVal)}%`
              : Math.round(maxVal).toLocaleString()}
          </span>
        </div>
        {showRail && (
          <div className="mt-2 border-t border-slate-200 pt-1.5">
            <div className="mb-1 text-[9.5px] font-medium text-slate-500">
              119 physical hubs (consolidated from 125 raw stations)
            </div>
            <div className="flex items-center gap-2.5 text-[10.5px] font-semibold text-slate-700">
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-green-600 ring-1 ring-white" /> BTS (61)
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-blue-600 ring-1 ring-white" /> MRT (50)
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-red-600 ring-1 ring-white" /> ARL (8)
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
