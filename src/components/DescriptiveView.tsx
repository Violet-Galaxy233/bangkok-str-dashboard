import { useMemo, useState } from 'react';
import type * as echarts from 'echarts';
import {
  Building2,
  Coins,
  Filter,
  MapPin,
  RotateCcw,
  Sparkles,
  TrainFront,
  TrendingUp,
} from 'lucide-react';
import type { DashboardBundle, FilterState, MapMetricKey } from '../types';
import { BangkokMap, type LiveDistrictMetric } from './BangkokMap';
import { EChart } from './EChart';

interface DescriptiveViewProps {
  data: DashboardBundle;
}

function weightedMedian(pairs: [number, number][]): number {
  if (!pairs.length) return 0;
  const sorted = [...pairs].sort((a, b) => a[0] - b[0]);
  const total = sorted.reduce((acc, x) => acc + x[1], 0);
  let run = 0;
  for (const [v, w] of sorted) {
    run += w;
    if (run >= total / 2) return v;
  }
  return sorted[sorted.length - 1][0];
}

const HOT_DISTRICTS = ['Watthana', 'Khlong Toei', 'Bang Rak', 'Huai Khwang', 'Pathum Wan'];

export function DescriptiveView({ data }: DescriptiveViewProps) {
  const [filters, setFilters] = useState<FilterState>({
    zone: 'ALL',
    district: 'ALL',
    roomType: 'ALL',
    hostTier: 'ALL',
    stayPolicy: 'ALL',
  });
  const [mapMetric, setMapMetric] = useState<MapMetricKey>('dens');
  const [amenityMode, setAmenityMode] = useState<'1br' | 'strict'>('1br');

  const isUnfiltered =
    filters.zone === 'ALL' &&
    filters.district === 'ALL' &&
    filters.roomType === 'ALL' &&
    filters.hostTier === 'ALL' &&
    filters.stayPolicy === 'ALL';

  const activeFilterCount = [
    filters.zone !== 'ALL',
    filters.district !== 'ALL',
    filters.roomType !== 'ALL',
    filters.hostTier !== 'ALL',
    filters.stayPolicy !== 'ALL',
  ].filter(Boolean).length;

  const toggleDistrict = (d: string) => {
    setFilters((prev) => ({
      ...prev,
      district: prev.district === d ? 'ALL' : d,
    }));
  };

  // Lightning-fast (<2ms) memoized aggregation across all filtered micro-slices
  const agg = useMemo(() => {
    // 1. District-level metrics for map (filtered by zone, roomType, hostTier, stayPolicy — NOT district so all 50 remain clickable!)
    const mapFiltered = data.records.filter(
      (r) =>
        (filters.zone === 'ALL' || r[1] === filters.zone) &&
        (filters.roomType === 'ALL' || r[2] === filters.roomType) &&
        (filters.hostTier === 'ALL' || r[3] === filters.hostTier) &&
        (filters.stayPolicy === 'ALL' || r[4] === filters.stayPolicy)
    );

    const dBuckets: Record<
      string,
      { n: number; comm: number; pPairs: [number, number][]; rPairs: [number, number][] }
    > = {};
    for (const r of mapFiltered) {
      const [dist, , , ht, , , n, , pMed, , rMed] = r;
      if (!dBuckets[dist]) dBuckets[dist] = { n: 0, comm: 0, pPairs: [], rPairs: [] };
      dBuckets[dist].n += n;
      if (ht === 'Commercial (10+)') dBuckets[dist].comm += n;
      dBuckets[dist].pPairs.push([pMed, n]);
      dBuckets[dist].rPairs.push([rMed, n]);
    }

    const noOtherFilters =
      filters.zone === 'ALL' &&
      filters.roomType === 'ALL' &&
      filters.hostTier === 'ALL' &&
      filters.stayPolicy === 'ALL';

    const districtMetrics: Record<string, LiveDistrictMetric> = {};
    const tableRows: LiveDistrictMetric[] = [];
    for (const [d, dm] of Object.entries(data.dist_meta)) {
      const b = dBuckets[d];
      const dn = b ? b.n : 0;
      const item: LiveDistrictMetric = {
        district: d,
        zone: dm.zone,
        n: dn,
        dens: Number((dn / dm.area).toFixed(1)),
        med_p: noOtherFilters ? dm.med_p : b ? Math.round(weightedMedian(b.pPairs)) : 0,
        comm: noOtherFilters ? dm.comm : dn ? Number(((b.comm / dn) * 100).toFixed(1)) : 0,
        rail: noOtherFilters ? dm.rail : b ? Number(weightedMedian(b.rPairs).toFixed(2)) : dm.rail,
      };
      districtMetrics[d] = item;
      if (dn > 0) tableRows.push(item);
    }
    tableRows.sort((a, b) => b.dens - a.dens);

    // 2. Full selection stats (including selected district!)
    const selRecs =
      filters.district === 'ALL'
        ? mapFiltered
        : mapFiltered.filter((r) => r[0] === filters.district);

    let nTot = 0,
      pSum = 0,
      commN = 0,
      ltN = 0,
      shN = 0,
      revN = 0,
      ratSum = 0,
      ratN = 0;
    const pPairs: [number, number][] = [];
    const stPairs: [number, number][] = [];
    const ltPairs: [number, number][] = [];
    const occPairs: [number, number][] = [];
    const rtMap: Record<string, number> = {
      'Entire home/apt': 0,
      'Private room': 0,
      'Shared room': 0,
      'Hotel room': 0,
    };
    const wPairs: [number, number][][] = [[], [], [], []];
    const wCnt = [0, 0, 0, 0];

    for (const r of selRecs) {
      const [, , rt, ht, pol, wb, n, ps, pm, om, , sh, rv, rSum, rN] = r;
      nTot += n;
      pSum += ps;
      if (ht === 'Commercial (10+)') commN += n;
      if (pol === 'Long-Term (>=28d)') {
        ltN += n;
        ltPairs.push([pm, n]);
      } else {
        stPairs.push([pm, n]);
      }
      shN += sh;
      revN += rv;
      ratSum += rSum;
      ratN += rN;
      pPairs.push([pm, n]);
      occPairs.push([om, n]);
      rtMap[rt] = (rtMap[rt] || 0) + n;
      wPairs[wb].push([pm, n]);
      wCnt[wb] += n;
    }

    const medPrice = isUnfiltered ? data.exact_global.med_price : Math.round(weightedMedian(pPairs));
    const meanPrice = nTot ? Math.round(pSum / nTot) : 0;
    const commPct = nTot ? (commN / nTot) * 100 : 0;
    const ltPct = nTot ? (ltN / nTot) * 100 : 0;
    const shPct = nTot ? (shN / nTot) * 100 : 0;
    const stMed = isUnfiltered ? data.exact_global.st_med : Math.round(weightedMedian(stPairs));
    const ltMed = isUnfiltered ? data.exact_global.lt_med : Math.round(weightedMedian(ltPairs));
    const medOcc = isUnfiltered ? data.exact_global.med_occ : Math.round(weightedMedian(occPairs));
    const avgRat = isUnfiltered ? data.exact_global.med_rat : ratN ? Number((ratSum / ratN).toFixed(2)) : 0;
    const wMeds = isUnfiltered
      ? data.exact_global.walk_meds
      : wPairs.map((arr) => Math.round(weightedMedian(arr)));
    const railPrem = wMeds[0] > 0 && wMeds[3] > 0 ? (wMeds[0] / wMeds[3] - 1) * 100 : null;

    return {
      districtMetrics,
      tableRows,
      nTot,
      medPrice,
      meanPrice,
      commPct,
      ltPct,
      shPct,
      revPct: nTot ? (revN / nTot) * 100 : 0,
      stMed,
      ltMed,
      medOcc,
      avgRat,
      rtMap,
      wMeds,
      wCnt,
      railPrem,
    };
  }, [data, filters, isUnfiltered]);

  // Chart 3: Rail Walkability Bar (ECharts)
  const transitOption = useMemo<echarts.EChartsOption>(() => {
    const labels = ['≤0.5 km', '0.5–1.0 km', '1.0–2.0 km', '>2.0 km'];
    const colors = ['#0D9488', '#1B365D', '#64748B', '#E05A47'];
    return {
      animationDuration: 350,
      grid: { left: 48, right: 14, top: 44, bottom: 28 },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: '#0F172A',
        borderWidth: 0,
        textStyle: { color: '#F8FAFC', fontSize: 12 },
        formatter: (params: unknown) => {
          const p = (params as Array<{ dataIndex: number; name: string; value: number }>)[0];
          const share = agg.nTot ? ((agg.wCnt[p.dataIndex] / agg.nTot) * 100).toFixed(1) : '0.0';
          return `<b>${p.name} from Core Rail</b><br/>Median Price: <b>฿${p.value.toLocaleString()}</b><br/>Listings: ${agg.wCnt[p.dataIndex].toLocaleString()} (${share}%)`;
        },
      },
      xAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: '#CBD5E1' } },
        axisLabel: { color: '#475569', fontSize: 11, fontWeight: 600 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: '#F1F5F9' } },
        axisLabel: { color: '#64748B', fontSize: 10.5, formatter: (v: number) => `฿${v}` },
      },
      series: [
        {
          type: 'bar',
          barWidth: '54%',
          data: agg.wMeds.map((v, i) => ({
            value: v,
            itemStyle: { color: colors[i], borderRadius: [6, 6, 0, 0] },
            label: {
              show: true,
              position: 'top',
              distance: 5,
              color: '#1E293B',
              fontWeight: 700,
              fontSize: 10.5,
              formatter: () => {
                const sh = agg.nTot ? Math.round((agg.wCnt[i] / agg.nTot) * 100) : 0;
                return v > 0 ? `฿${v.toLocaleString()}\n(${sh}%)` : '—';
              },
            },
          })),
        },
      ],
    };
  }, [agg.wMeds, agg.wCnt, agg.nTot]);

  // Chart 4: 36-Month Seasonality Smooth Line + Peak Bands (ECharts)
  const tsOption = useMemo<echarts.EChartsOption>(() => {
    return {
      animationDuration: 400,
      grid: { left: 48, right: 16, top: 28, bottom: 38 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#0F172A',
        borderWidth: 0,
        textStyle: { color: '#F8FAFC', fontSize: 12 },
        formatter: (params: unknown) => {
          const p = (params as Array<{ name: string; value: number }>)[0];
          return `<b>${p.name}</b><br/>Guest Reviews: <b>${p.value.toLocaleString()}</b>`;
        },
      },
      xAxis: {
        type: 'category',
        data: data.ts.ym,
        axisLine: { lineStyle: { color: '#CBD5E1' } },
        axisLabel: { color: '#64748B', fontSize: 10, rotate: 30, interval: 4 },
      },
      yAxis: {
        type: 'value',
        min: 4000,
        max: 23500,
        splitLine: { lineStyle: { color: '#F1F5F9' } },
        axisLabel: { color: '#64748B', fontSize: 10.5, formatter: (v: number) => `${v / 1000}k` },
      },
      series: [
        {
          type: 'line',
          smooth: 0.25,
          symbol: 'circle',
          symbolSize: 5,
          lineStyle: { color: '#1B365D', width: 2.5 },
          itemStyle: { color: '#1B365D' },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(27, 54, 93, 0.16)' },
                { offset: 1, color: 'rgba(27, 54, 93, 0.01)' },
              ],
            },
          },
          data: data.ts.cnt,
          markArea: {
            silent: true,
            itemStyle: { color: 'rgba(245, 158, 11, 0.14)' },
            data: [
              [{ xAxis: '2023-11' }, { xAxis: '2024-02' }],
              [{ xAxis: '2024-11' }, { xAxis: '2025-02' }],
              [{ xAxis: '2025-11' }, { xAxis: '2026-02' }],
            ],
          },
          markPoint: {
            symbol: 'circle',
            symbolSize: 8,
            itemStyle: { color: '#E05A47' },
            label: { show: true, position: 'top', color: '#DC2626', fontWeight: 700, fontSize: 10.5 },
            data: [
              { name: 'Peak 2024', coord: ['2024-02', 12265], value: '12.3k' },
              { name: 'Peak 2025', coord: ['2025-01', 17371], value: '17.4k' },
              { name: 'Peak 2026', coord: ['2026-01', 20614], value: '20.6k' },
            ],
          },
        },
      ],
    };
  }, [data.ts]);

  // Chart 5: k-means 5 Market Segments Bubble (ECharts)
  const kmOption = useMemo<echarts.EChartsOption>(() => {
    const colorMap: Record<string, string> = {
      'Upscale Villas': '#1B365D',
      'High-Perf. Central': '#0D9488',
      'Low-Activity Comm.': '#E05A47',
      'Longer-Stay ≥28d': '#E69F00',
      'Outer Suburban': '#64748B',
    };
    return {
      animationDuration: 400,
      grid: { left: 52, right: 20, top: 24, bottom: 38 },
      tooltip: {
        backgroundColor: '#0F172A',
        borderWidth: 0,
        textStyle: { color: '#F8FAFC', fontSize: 12 },
        formatter: (params: unknown) => {
          const d = (params as { data: { meta: DashboardBundle['km'][0] } }).data.meta;
          return `<b>${d.persona}</b><br/>Portfolio Share: <b>${d.share}%</b> (${d.n.toLocaleString()} listings)<br/>Median Asking Price: <b>฿${d.price.toLocaleString()}</b><br/>Mean Amenities: <b>${d.amen}</b><br/>Median Est. Occupancy: <b>${d.occ} nights/yr</b><br/>Median Rail Dist: <b>${d.rail} km</b>`;
        },
      },
      xAxis: {
        type: 'value',
        name: 'Mean Amenities',
        nameLocation: 'middle',
        nameGap: 23,
        nameTextStyle: { color: '#64748B', fontSize: 10.5, fontWeight: 600 },
        min: 15,
        max: 41,
        splitLine: { lineStyle: { color: '#F1F5F9' } },
        axisLabel: { color: '#64748B', fontSize: 10.5 },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: 6500,
        splitLine: { lineStyle: { color: '#F1F5F9' } },
        axisLabel: { color: '#64748B', fontSize: 10.5, formatter: (v: number) => `฿${v}` },
      },
      series: [
        {
          type: 'scatter',
          data: data.km.map((r) => ({
            value: [r.amen, r.price],
            symbolSize: Math.max(20, r.share * 1.38),
            meta: r,
            itemStyle: {
              color: colorMap[r.short] || '#1B365D',
              opacity: 0.88,
              borderColor: '#FFFFFF',
              borderWidth: 2,
              shadowBlur: 8,
              shadowColor: 'rgba(15,23,42,0.14)',
            },
            label: {
              show: true,
              position:
                r.short === 'Upscale Villas'
                  ? 'left'
                  : r.short === 'Outer Suburban' || r.short === 'Longer-Stay ≥28d'
                  ? 'bottom'
                  : 'top',
              distance: 5,
              color: '#1E293B',
              fontSize: 10,
              fontWeight: 700,
              formatter: () => `${r.short}\n${r.share}% · ${r.occ}n`,
            },
          })),
        },
      ],
    };
  }, [data.km]);

  // BQ3 Amenity Premium Horizontal Bar (ECharts — toggleable 1-BR vs Strict Inner-Core Condo!)
  const amenOption = useMemo<echarts.EChartsOption>(() => {
    const items = [...data.am]
      .sort((a, b) => (amenityMode === '1br' ? b.prem1br - a.prem1br : b.premStrict - a.premStrict))
      .slice(0, 8);
    const vals = items.map((x) => (amenityMode === '1br' ? x.prem1br : x.premStrict));
    return {
      animationDuration: 350,
      grid: { left: 132, right: 56, top: 8, bottom: 26 },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: '#0F172A',
        borderWidth: 0,
        textStyle: { color: '#F8FAFC', fontSize: 12 },
        formatter: (params: unknown) => {
          const i = (params as Array<{ dataIndex: number }>)[0].dataIndex;
          const it = items[i];
          return `<b>${it.name}</b> (${it.pen}% market penetration)<br/>1-BR Controlled Premium: <b>${it.prem1br >= 0 ? '+' : ''}${it.prem1br}%</b><br/>Strict Inner-Core ST Condo: <b>${it.premStrict >= 0 ? '+' : ''}${it.premStrict}%</b><br/>Cleanliness / Value Delta: <b>+${it.cleanDelta} / +${it.valDelta} ★</b>`;
        },
      },
      xAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: '#F1F5F9' } },
        axisLabel: { color: '#64748B', fontSize: 10.5, formatter: (v: number) => `${v}%` },
      },
      yAxis: {
        type: 'category',
        inverse: true,
        data: items.map((x) => x.name),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: '#334155', fontSize: 11.5, fontWeight: 600 },
      },
      series: [
        {
          type: 'bar',
          barWidth: 16,
          data: vals.map((v) => ({
            value: v,
            itemStyle: {
              color: v >= 4 ? '#0D9488' : v >= 0 ? '#64748B' : '#E05A47',
              borderRadius: v >= 0 ? [0, 5, 5, 0] : [5, 0, 0, 5],
            },
            label: {
              show: true,
              position: v >= 0 ? 'right' : 'left',
              color: '#1E293B',
              fontWeight: 700,
              fontSize: 11,
              formatter: () => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`,
            },
          })),
        },
      ],
    };
  }, [data.am, amenityMode]);

  const rtRows = [
    { name: 'Entire home/apt', color: 'bg-[#E05A47]', n: agg.rtMap['Entire home/apt'] || 0 },
    { name: 'Private room', color: 'bg-teal-600', n: agg.rtMap['Private room'] || 0 },
    { name: 'Shared room', color: 'bg-amber-500', n: agg.rtMap['Shared room'] || 0 },
    { name: 'Hotel room', color: 'bg-[#1B365D]', n: agg.rtMap['Hotel room'] || 0 },
  ];

  return (
    <div className="space-y-4">
      {/* Compact Sticky Filter Strip */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-200/90 bg-white px-4 py-3 shadow-xs">
        <div className="flex items-center gap-1.5 pr-2 text-xs font-bold uppercase tracking-wider text-slate-500 border-r border-slate-200">
          <Filter className="h-3.5 w-3.5 text-teal-600" />
          Filters
          {activeFilterCount > 0 && (
            <span className="ml-0.5 rounded-full bg-teal-600 px-1.5 py-0.2 text-[10px] text-white">
              {activeFilterCount}
            </span>
          )}
        </div>

        <select
          value={filters.zone}
          onChange={(e) => setFilters((f) => ({ ...f, zone: e.target.value, district: 'ALL' }))}
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-slate-300 focus:border-teal-600 focus:outline-none cursor-pointer"
        >
          <option value="ALL">All Urban Zones (50)</option>
          <option value="Inner Core">Inner Core (21)</option>
          <option value="Middle Ring">Middle Ring (21)</option>
          <option value="Outer Suburban">Outer Suburban (8)</option>
        </select>

        <select
          value={filters.district}
          onChange={(e) => setFilters((f) => ({ ...f, district: e.target.value }))}
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-slate-300 focus:border-teal-600 focus:outline-none cursor-pointer"
        >
          <option value="ALL">All 50 Districts (Click Map)</option>
          {Object.keys(data.dist_meta)
            .sort()
            .map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
        </select>

        <select
          value={filters.roomType}
          onChange={(e) => setFilters((f) => ({ ...f, roomType: e.target.value }))}
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-slate-300 focus:border-teal-600 focus:outline-none cursor-pointer"
        >
          <option value="ALL">All Room Types</option>
          <option value="Entire home/apt">Entire home/apt</option>
          <option value="Private room">Private room</option>
          <option value="Shared room">Shared room</option>
          <option value="Hotel room">Hotel room</option>
        </select>

        <select
          value={filters.hostTier}
          onChange={(e) => setFilters((f) => ({ ...f, hostTier: e.target.value }))}
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-slate-300 focus:border-teal-600 focus:outline-none cursor-pointer"
        >
          <option value="ALL">All Host Tiers</option>
          <option value="Commercial (10+)">Commercial (10+)</option>
          <option value="Small Multi (2-9)">Small Multi (2-9)</option>
          <option value="Solo (1)">Solo (1)</option>
        </select>

        <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
          {[
            ['ALL', 'All Stays'],
            ['Short-Term (<28d)', 'Short-Term'],
            ['Long-Term (>=28d)', 'Longer-Stay ≥28d'],
          ].map(([val, lbl]) => (
            <button
              key={val}
              onClick={() => setFilters((f) => ({ ...f, stayPolicy: val }))}
              className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                filters.stayPolicy === val
                  ? 'bg-[#1B365D] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {activeFilterCount > 0 && (
          <button
            onClick={() =>
              setFilters({ zone: 'ALL', district: 'ALL', roomType: 'ALL', hostTier: 'ALL', stayPolicy: 'ALL' })
            }
            className="ml-auto flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset All
          </button>
        )}
      </div>

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Active Listings</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-[#1B365D]">
              <Building2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums">
            {agg.nTot.toLocaleString()}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {((agg.nTot / data.exact_global.n) * 100).toFixed(1)}% of 28,419 active Bangkok supply
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Median Nightly Rate</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
              <Coins className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums">
            {agg.nTot ? `฿${agg.medPrice.toLocaleString()}` : 'N/A'}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {isUnfiltered
              ? `Mean ฿2,243 · IQR ฿1,037–฿2,519`
              : `Mean ฿${agg.meanPrice.toLocaleString()} in selection`}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Rail Proximity Gap (≤0.5 km)</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-50 text-[#E05A47]">
              <TrainFront className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-[#E05A47] tabular-nums">
            {agg.railPrem !== null ? `${agg.railPrem >= 0 ? '+' : ''}${agg.railPrem.toFixed(1)}%` : 'N/A'}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
            ≤0.5 km ฿{agg.wMeds[0].toLocaleString()} vs. &gt;2.0 km ฿{agg.wMeds[3].toLocaleString()}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Commercial Share (10+)</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums">
            {agg.commPct.toFixed(1)}%
          </div>
          <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
            Longer-Stay ≥28d: {agg.ltPct.toFixed(1)}% · Superhost: {agg.shPct.toFixed(1)}%
          </div>
        </div>
      </div>

      {/* HERO SPLIT ROW: Inside Airbnb-Inspired Clickable Map (Left 8) + Live Breakdown Panel (Right 4) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs lg:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
                Chart 1 · Interactive 50-District Geospatial Choropleth + 119 Rail Hubs (PDPA-Safe)
              </div>
              <div className="text-xs text-slate-500">
                Click any Bangkok district polygon to cross-filter the entire dashboard in real time
              </div>
            </div>
            <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
              {(
                [
                  ['dens', 'Density / km²'],
                  ['med_p', 'Median Price'],
                  ['comm', 'Commercial %'],
                  ['n', 'Listings'],
                ] as [MapMetricKey, string][]
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  onClick={() => setMapMetric(k)}
                  className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                    mapMetric === k ? 'bg-[#1B365D] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <BangkokMap
            geojson={data.geojson}
            rail={data.rail}
            districtMetrics={agg.districtMetrics}
            metric={mapMetric}
            selectedDistrict={filters.district}
            onSelectDistrict={toggleDistrict}
          />
        </div>

        {/* Right Side Panel (Inside Airbnb Live Explorer Style) */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs lg:col-span-4">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
                  Chart 2 · Live Selection Snapshot
                </div>
                <h3 className="mt-0.5 text-lg font-extrabold text-slate-900">
                  {filters.district === 'ALL' ? 'All Bangkok (50 Districts)' : filters.district}
                </h3>
              </div>
              {filters.district !== 'ALL' && (
                <button
                  onClick={() => setFilters((f) => ({ ...f, district: 'ALL' }))}
                  className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-200 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Quick-jump Core District Pills */}
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {HOT_DISTRICTS.map((d) => (
                <button
                  key={d}
                  onClick={() => toggleDistrict(d)}
                  className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition cursor-pointer ${
                    filters.district === d
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <MapPin className="h-2.5 w-2.5" /> {d}
                </button>
              ))}
            </div>

            {/* Smooth Animated Room Type Breakdown */}
            <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-3.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                <span>Room Type Mix</span>
                <span className="tabular-nums text-slate-500">{agg.nTot.toLocaleString()} listings</span>
              </div>
              {rtRows.map((rt) => {
                const pct = agg.nTot ? (rt.n / agg.nTot) * 100 : 0;
                return (
                  <div key={rt.name}>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="font-semibold text-slate-700">{rt.name}</span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {rt.n.toLocaleString()}{' '}
                        <span className="font-medium text-slate-500">({pct.toFixed(1)}%)</span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${rt.color} transition-all duration-300`}
                        style={{ width: `${Math.max(pct, pct > 0 ? 1.5 : 0)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Activity & Stay Policy Grid */}
          <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/90 p-3">
            <div className="rounded-lg bg-white p-2.5 border border-slate-100">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Short-Term (&lt;28d)</div>
              <div className="mt-0.5 text-lg font-extrabold text-[#E05A47] tabular-nums">
                {agg.stMed ? `฿${agg.stMed.toLocaleString()}` : 'N/A'}
              </div>
              <div className="text-[11px] text-slate-500">{(100 - agg.ltPct).toFixed(1)}% of view</div>
            </div>
            <div className="rounded-lg bg-white p-2.5 border border-slate-100">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Longer-Stay (≥28d)</div>
              <div className="mt-0.5 text-lg font-extrabold text-amber-600 tabular-nums">
                {agg.ltMed ? `฿${agg.ltMed.toLocaleString()}` : 'N/A'}
              </div>
              <div className="text-[11px] text-slate-500">{agg.ltPct.toFixed(1)}% ≥28d group</div>
            </div>
            <div className="rounded-lg bg-white p-2.5 border border-slate-100">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Median Est. Occ.</div>
              <div className="mt-0.5 text-lg font-extrabold text-teal-700 tabular-nums">{agg.medOcc} nights/yr</div>
              <div className="text-[11px] text-slate-500">San Francisco Model</div>
            </div>
            <div className="rounded-lg bg-white p-2.5 border border-slate-100">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Guest Rating</div>
              <div className="mt-0.5 text-lg font-extrabold text-[#1B365D] tabular-nums">
                {agg.avgRat ? `${agg.avgRat.toFixed(2)} ★` : 'N/A'}
              </div>
              <div className="text-[11px] text-slate-500">{agg.revPct.toFixed(1)}% reviewed</div>
            </div>
          </div>
        </div>
      </div>

      {/* ANALYTICAL BENTO ROW: 3 Heterogeneous ECharts (Bar, Line, Bubble) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
            Chart 3 · Core-Rail Proximity (Straight-Line)
          </div>
          <div className="mb-1 text-xs text-slate-500">Median asking price by straight-line distance to 119 hubs</div>
          <EChart option={transitOption} height={275} />
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
            Chart 4 · 36-Month Seasonality (Line + Peak Bands)
          </div>
          <div className="mb-1 text-xs text-slate-500">
            Sep 2023 – Aug 2026 (+36.0% Nov–Feb review activity vs. May–Jun)
          </div>
          <EChart option={tsOption} height={275} />
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
            Chart 5 · k-means Market Segments (Multivariate Bubble)
          </div>
          <div className="mb-1 text-xs text-slate-500">
            Exploratory k = 5 profiles (Sil = 0.183): 36.3% low-activity comm. vs. 31.1% central
          </div>
          <EChart option={kmOption} height={275} />
        </div>
      </div>

      {/* BOTTOM ROW: BQ3 Amenity Premium + Clickable Top Districts Leaderboard */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs lg:col-span-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-teal-700">
                <Sparkles className="h-3.5 w-3.5" /> BQ3 · Controlled Amenity Pricing Power
              </div>
              <div className="text-xs text-slate-500">Solves Simpson&apos;s Paradox across unit sizes</div>
            </div>
            <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
              <button
                onClick={() => setAmenityMode('1br')}
                className={`rounded-md px-2 py-0.5 transition cursor-pointer ${
                  amenityMode === '1br' ? 'bg-teal-600 text-white' : 'text-slate-600'
                }`}
              >
                1-BR Entire
              </button>
              <button
                onClick={() => setAmenityMode('strict')}
                className={`rounded-md px-2 py-0.5 transition cursor-pointer ${
                  amenityMode === 'strict' ? 'bg-teal-600 text-white' : 'text-slate-600'
                }`}
              >
                Inner ST Condo
              </button>
            </div>
          </div>
          <EChart option={amenOption} height={245} />
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs lg:col-span-7">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
                Top Filtered Bangkok Districts by Active Supply Density
              </div>
              <div className="text-xs text-slate-500">Click any row to isolate that district on the map above</div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-2">District (BMA)</th>
                  <th className="py-2 px-2">Zone</th>
                  <th className="py-2 px-2 text-right">Listings</th>
                  <th className="py-2 px-2 text-right">Density / km²</th>
                  <th className="py-2 px-2 text-right">Median THB</th>
                  <th className="py-2 px-2 text-right">Comm %</th>
                  <th className="py-2 pl-2 text-right">Rail km</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {agg.tableRows.slice(0, 8).map((r) => {
                  const active = filters.district === r.district;
                  return (
                    <tr
                      key={r.district}
                      onClick={() => toggleDistrict(r.district)}
                      className={`cursor-pointer transition ${
                        active ? 'bg-teal-50/90 font-semibold' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2 pr-2 font-semibold text-slate-900">{r.district}</td>
                      <td className="py-2 px-2">
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-medium text-slate-600">
                          {r.zone}
                        </span>
                      </td>
                      <td className="py-2 px-2 text-right">{r.n.toLocaleString()}</td>
                      <td className="py-2 px-2 text-right font-bold text-[#1B365D]">{r.dens.toFixed(1)}</td>
                      <td className="py-2 px-2 text-right font-semibold text-slate-900">
                        ฿{r.med_p.toLocaleString()}
                      </td>
                      <td className="py-2 px-2 text-right text-slate-600">{r.comm.toFixed(1)}%</td>
                      <td className="py-2 pl-2 text-right text-slate-600">{r.rail.toFixed(2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
