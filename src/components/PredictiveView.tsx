import { useMemo, useState } from 'react';
import type * as echarts from 'echarts';
import {
  Activity,
  CheckCircle2,
  Cpu,
  GitBranch,
  ShieldCheck,
  Sliders,
  Sparkles,
  Target,
} from 'lucide-react';
import type { DashboardBundle, DTTreeModel } from '../types';
import { predictWithExactTree } from '../utils/treeInference';
import { EChart } from './EChart';

interface PredictiveViewProps {
  data: DashboardBundle;
  treeModel: DTTreeModel;
}

const PRESETS = [
  {
    label: 'Watthana 1-BR Transit Condo',
    district: 'Watthana',
    roomType: 'Entire home/apt',
    propGroup: 'Condo',
    railSys: 'BTS',
    bedrooms: 1,
    accommodates: 2,
    bathrooms: 1,
    minNights: 1,
    cbdKm: 1.5,
    railKm: 0.35,
    hostSize: 15,
    tenure: 4,
    amenities: { pool: true, kitchen: true, gym: true, elevator: true, selfCheckin: true, washer: true, workspace: true, sauna: false },
  },
  {
    label: 'Khlong Toei 3-BR Family Suite',
    district: 'Khlong Toei',
    roomType: 'Entire home/apt',
    propGroup: 'Condo',
    railSys: 'BTS',
    bedrooms: 3,
    accommodates: 6,
    bathrooms: 3,
    minNights: 2,
    cbdKm: 2.0,
    railKm: 0.45,
    hostSize: 5,
    tenure: 5,
    amenities: { pool: true, kitchen: true, gym: true, elevator: true, selfCheckin: true, washer: true, workspace: true, sauna: true },
  },
  {
    label: 'Longer-Stay ≥28d Huai Khwang',
    district: 'Huai Khwang',
    roomType: 'Entire home/apt',
    propGroup: 'Condo',
    railSys: 'MRT',
    bedrooms: 1,
    accommodates: 2,
    bathrooms: 1,
    minNights: 30,
    cbdKm: 3.2,
    railKm: 0.6,
    hostSize: 25,
    tenure: 3,
    amenities: { pool: true, kitchen: true, gym: true, elevator: true, selfCheckin: false, washer: true, workspace: true, sauna: false },
  },
  {
    label: 'Phra Nakhon Budget Room',
    district: 'Phra Nakhon',
    roomType: 'Private room',
    propGroup: 'House / Townhouse',
    railSys: 'MRT',
    bedrooms: 1,
    accommodates: 2,
    bathrooms: 1,
    minNights: 1,
    cbdKm: 4.2,
    railKm: 1.4,
    hostSize: 2,
    tenure: 3,
    amenities: { pool: false, kitchen: false, gym: false, elevator: false, selfCheckin: true, washer: false, workspace: false, sauna: false },
  },
];

export function PredictiveView({ data, treeModel }: PredictiveViewProps) {
  const [district, setDistrict] = useState('Watthana');
  const [roomType, setRoomType] = useState('Entire home/apt');
  const [propGroup, setPropGroup] = useState('Condo');
  const [railSys, setRailSys] = useState('BTS');
  const [bedrooms, setBedrooms] = useState(1);
  const [accommodates, setAccommodates] = useState(2);
  const [bathrooms, setBathrooms] = useState(1);
  const [minNights, setMinNights] = useState(1);
  const [cbdKm, setCbdKm] = useState(1.5);
  const [railKm, setRailKm] = useState(0.35);
  const [hostSize, setHostSize] = useState(15);
  const [tenure, setTenure] = useState(4);
  const [amen, setAmen] = useState({
    pool: true,
    kitchen: true,
    gym: true,
    elevator: true,
    selfCheckin: true,
    washer: true,
    workspace: true,
    sauna: false,
  });
  const [scatterRoom, setScatterRoom] = useState('ALL');

  const dInfo = data.dist_meta[district] || Object.values(data.dist_meta)[0];

  const handleDistrictChange = (newDist: string) => {
    setDistrict(newDist);
    const dm = data.dist_meta[newDist];
    if (dm) {
      setCbdKm(Math.min(20, Number(dm.cbd.toFixed(1))));
      setRailKm(Math.min(10, Number(dm.rail.toFixed(2))));
    }
  };

  const applyPreset = (p: (typeof PRESETS)[0]) => {
    setDistrict(p.district);
    setRoomType(p.roomType);
    setPropGroup(p.propGroup);
    setRailSys(p.railSys);
    setBedrooms(p.bedrooms);
    setAccommodates(p.accommodates);
    setBathrooms(p.bathrooms);
    setMinNights(p.minNights);
    setCbdKm(p.cbdKm);
    setRailKm(p.railKm);
    setHostSize(p.hostSize);
    setTenure(p.tenure);
    setAmen(p.amenities);
  };

  // EXACT 31-feature scikit-learn DecisionTreeRegressor inference in <0.05ms!
  const inference = useMemo(() => {
    const activeFlags = Object.values(amen).filter(Boolean).length;
    const estAmenityCount = 14 + activeFlags * 3;
    const numInput: Record<string, number> = {
      accommodates,
      bathrooms_num: bathrooms,
      bedrooms_clean: bedrooms,
      beds: Math.max(1, bedrooms, Math.ceil(accommodates / 2)),
      is_shared_bath: roomType === 'Shared room' ? 1 : 0,
      dist_cbd_km: cbdKm,
      dist_nearest_rail_km: railKm,
      rail_stations_within_1km: railKm <= 0.5 ? 2 : railKm <= 1.0 ? 1 : 0,
      district_listings_per_km2: dInfo.dens,
      pop_density_per_km2: dInfo.pop_dens,
      amenity_count: estAmenityCount,
      has_pool: amen.pool ? 1 : 0,
      has_gym: amen.gym ? 1 : 0,
      has_elevator: amen.elevator ? 1 : 0,
      has_self_checkin: amen.selfCheckin ? 1 : 0,
      has_kitchen: amen.kitchen ? 1 : 0,
      has_washer: amen.washer ? 1 : 0,
      has_parking: 1,
      has_workspace: amen.workspace ? 1 : 0,
      has_balcony: amen.pool ? 1 : 0,
      has_sauna_or_hottub: amen.sauna ? 1 : 0,
      minimum_nights_clean: minNights,
      is_long_term_min: minNights >= 28 ? 1 : 0,
      host_is_superhost_bin: hostSize >= 5 ? 1 : 0,
      host_tenure_years: tenure,
      log_host_listings: Math.log1p(hostSize),
    };
    const catInput: Record<string, string> = {
      room_type: roomType,
      property_group: propGroup,
      bma_urban_zone: dInfo.zone,
      district_bma: district,
      nearest_rail_system: railSys,
    };
    return predictWithExactTree(treeModel, numInput, catInput);
  }, [
    treeModel,
    district,
    dInfo,
    roomType,
    propGroup,
    railSys,
    bedrooms,
    accommodates,
    bathrooms,
    minNights,
    cbdKm,
    railKm,
    hostSize,
    tenure,
    amen,
  ]);

  const vsDistPct = dInfo.med_p > 0 ? (inference.predThb / dInfo.med_p - 1) * 100 : 0;
  const monsoonRate = Math.round(inference.predThb * 0.9);
  const coolPeakRate = Math.round(inference.predThb * 1.15);

  // Chart 6: Predicted vs Actual Scatter (with y = x identity line)
  const pvaOption = useMemo<echarts.EChartsOption>(() => {
    const rtColors: Record<string, string> = {
      'Entire home/apt': '#1B365D',
      'Private room': '#E05A47',
      'Hotel room': '#0D9488',
      'Shared room': '#E69F00',
    };
    const types = scatterRoom === 'ALL' ? Object.keys(rtColors) : [scatterRoom];
    const series: echarts.SeriesOption[] = types.map((rt) => ({
      name: rt,
      type: 'scatter',
      symbolSize: 5.5,
      itemStyle: { color: rtColors[rt], opacity: 0.44 },
      data: data.tp
        .filter((r) => r[0] === rt && r[3] <= 12000 && r[4] <= 12000)
        .map((r) => ({ value: [r[3], r[4]], dist: r[2], err: r[5] })),
    }));
    series.push({
      name: 'Perfect Fit (y = x)',
      type: 'line',
      symbol: 'none',
      lineStyle: { color: '#E05A47', width: 2.2, type: 'dashed' },
      data: [
        [200, 200],
        [12000, 12000],
      ],
      silent: true,
    });
    return {
      animationDuration: 300,
      grid: { left: 54, right: 16, top: 20, bottom: 72 },
      legend: {
        bottom: 2,
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { fontSize: 10, color: '#475569' },
      },
      tooltip: {
        backgroundColor: '#0F172A',
        borderWidth: 0,
        textStyle: { color: '#F8FAFC', fontSize: 12 },
        formatter: (p: unknown) => {
          const item = p as { seriesName: string; data: { value: [number, number]; dist?: string; err?: number } };
          if (!item.data?.dist) return '';
          return `<b>${item.data.dist}</b> (${item.seriesName})<br/>Actual: <b>฿${item.data.value[0].toLocaleString()}</b><br/>Predicted: <b>฿${item.data.value[1].toLocaleString()}</b><br/>Abs Error: ฿${item.data.err?.toLocaleString()}`;
        },
      },
      xAxis: {
        type: 'value',
        name: 'Actual Nightly Price (THB)',
        nameLocation: 'middle',
        nameGap: 20,
        nameTextStyle: { color: '#64748B', fontSize: 10.5 },
        min: 0,
        max: 12000,
        splitLine: { lineStyle: { color: '#F1F5F9' } },
        axisLabel: { color: '#64748B', fontSize: 10, formatter: (v: number) => `${v / 1000}k` },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: 12000,
        splitLine: { lineStyle: { color: '#F1F5F9' } },
        axisLabel: { color: '#64748B', fontSize: 10, formatter: (v: number) => `฿${v / 1000}k` },
      },
      series,
    };
  }, [data.tp, scatterRoom]);

  // Chart 7: Top 10 Aggregated Logical Feature Drivers
  const fiOption = useMemo<echarts.EChartsOption>(
    () => ({
      animationDuration: 350,
      grid: { left: 132, right: 44, top: 10, bottom: 26 },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: '#0F172A',
        borderWidth: 0,
        textStyle: { color: '#F8FAFC', fontSize: 12 },
      },
      xAxis: {
        type: 'value',
        max: 44,
        splitLine: { lineStyle: { color: '#F1F5F9' } },
        axisLabel: { color: '#64748B', fontSize: 10.5, formatter: (v: number) => `${v}%` },
      },
      yAxis: {
        type: 'category',
        inverse: true,
        data: data.fi.map((x) => x.name),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: '#334155', fontSize: 11, fontWeight: 600 },
      },
      series: [
        {
          type: 'bar',
          barWidth: 16,
          data: data.fi.map((x, idx) => ({
            value: x.pct,
            itemStyle: {
              color: idx < 3 ? '#1B365D' : '#0D9488',
              borderRadius: [0, 5, 5, 0],
            },
            label: {
              show: true,
              position: 'right',
              color: '#1E293B',
              fontWeight: 700,
              fontSize: 10.5,
              formatter: `${x.pct}%`,
            },
          })),
        },
      ],
    }),
    [data.fi]
  );

  // Chart 8: 5-Model Test-Set MAE Comparison
  const modOption = useMemo<echarts.EChartsOption>(() => {
    const clrs = ['#64748B', '#E69F00', '#4A90E2', '#E05A47', '#0D9488'];
    return {
      animationDuration: 350,
      grid: { left: 152, right: 98, top: 12, bottom: 26 },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: '#0F172A',
        borderWidth: 0,
        textStyle: { color: '#F8FAFC', fontSize: 12 },
        formatter: (params: unknown) => {
          const i = (params as Array<{ dataIndex: number }>)[0].dataIndex;
          const m = data.mod[i];
          return `<b>${m.name}</b><br/>Test MAE: <b>฿${m.mae.toFixed(1)}</b> (${m.red > 0 ? '−' + m.red + '% vs baseline' : 'Baseline'})<br/>Test log R²: <b>${m.r2.toFixed(3)}</b> · THB R²: <b>${m.thb_r2.toFixed(3)}</b>`;
        },
      },
      xAxis: {
        type: 'value',
        max: 1450,
        splitLine: { lineStyle: { color: '#F1F5F9' } },
        axisLabel: { color: '#64748B', fontSize: 10.5, formatter: (v: number) => `฿${v}` },
      },
      yAxis: {
        type: 'category',
        inverse: true,
        data: data.mod.map((m) =>
          m.name.replace(' (Primary d=12)', ' (d=12)').replace(' (Cold-Start)', '')
        ),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: '#334155', fontSize: 11, fontWeight: 600 },
      },
      series: [
        {
          type: 'bar',
          barWidth: 22,
          data: data.mod.map((m, idx) => ({
            value: m.mae,
            itemStyle: { color: clrs[idx], borderRadius: [0, 6, 6, 0] },
            label: {
              show: true,
              position: 'right',
              color: '#1E293B',
              fontWeight: 700,
              fontSize: 10.5,
              formatter: `฿${Math.round(m.mae).toLocaleString()} (R²=${m.r2.toFixed(2)})`,
            },
          })),
        },
      ],
    };
  }, [data.mod]);

  return (
    <div className="space-y-4">
      {/* 4 Predictive Model Performance KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Primary Decision Tree</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
              <GitBranch className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums">log R² = 0.664</div>
          <div className="mt-0.5 text-xs text-slate-500">THB R² = 0.561 · depth = 12 (5-fold CV)</div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Hold-Out Test MAE</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-50 text-[#E05A47]">
              <Target className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-[#E05A47] tabular-nums">฿679 / night</div>
          <div className="mt-0.5 text-xs text-slate-500">−42.7% error vs. Baseline (฿1,186)</div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">kNN Comparables Ceiling</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-[#1B365D]">
              <Activity className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums">log R² = 0.714</div>
          <div className="mt-0.5 text-xs text-slate-500">MAE ฿607 (−48.8%) · local comps effect</div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Cold-Start Integrity</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <ShieldCheck className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums">31 Pre-Launch</div>
          <div className="mt-0.5 text-xs text-slate-500">Exact scikit-learn tree running live in browser</div>
        </div>
      </div>

      {/* LIVE 60-FPS COLD-START PRICING SIMULATOR (EXACT SCIKIT-LEARN TREE!) */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-teal-700">
              <Cpu className="h-3.5 w-3.5" /> Real-Time Cold-Start Pricing Studio (Exact 31-Feature Scikit-Learn Tree · &lt;0.1 ms)
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Adjust any property feature below to execute our trained depth-12 Decision Tree live and inspect its decision rule trace
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-400 mr-1">Demo Presets:</span>
            {PRESETS.map((p) => (
              <button
                key={p.label}
                onClick={() => applyPreset(p)}
                className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-teal-500 hover:bg-teal-50 hover:text-teal-800 transition cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Controls (8 cols) */}
          <div className="space-y-4 lg:col-span-8">
            {/* Row 1: Categorical Selects */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">District (BMA)</label>
                <select
                  value={district}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800 focus:border-teal-600 focus:outline-none"
                >
                  {Object.keys(data.dist_meta).sort().map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">Room Type</label>
                <select
                  value={roomType}
                  onChange={(e) => setRoomType(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800 focus:border-teal-600 focus:outline-none"
                >
                  {['Entire home/apt', 'Private room', 'Hotel room', 'Shared room'].map((x) => (
                    <option key={x} value={x}>{x}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">Property Group</label>
                <select
                  value={propGroup}
                  onChange={(e) => setPropGroup(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800 focus:border-teal-600 focus:outline-none"
                >
                  {['Condo', 'Rental Unit / Loft', 'House / Townhouse', 'Serviced Apt', 'Hotel / Boutique', 'Villa', 'Hostel', 'Other Specialty'].map((x) => (
                    <option key={x} value={x}>{x}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">Nearest Rail</label>
                <select
                  value={railSys}
                  onChange={(e) => setRailSys(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800 focus:border-teal-600 focus:outline-none"
                >
                  {['BTS', 'MRT', 'ARL'].map((x) => (
                    <option key={x} value={x}>{x}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Row 2: Numeric Sliders */}
            <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 sm:grid-cols-4">
              <div>
                <div className="mb-1 flex justify-between text-xs"><span className="font-semibold text-slate-600">Bedrooms</span><b className="tabular-nums text-slate-900">{bedrooms}</b></div>
                <input type="range" min={0} max={8} step={1} value={bedrooms} onChange={(e) => setBedrooms(+e.target.value)} className="w-full accent-teal-600 cursor-pointer" />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs"><span className="font-semibold text-slate-600">Guests</span><b className="tabular-nums text-slate-900">{accommodates}</b></div>
                <input type="range" min={1} max={16} step={1} value={accommodates} onChange={(e) => setAccommodates(+e.target.value)} className="w-full accent-teal-600 cursor-pointer" />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs"><span className="font-semibold text-slate-600">Bathrooms</span><b className="tabular-nums text-slate-900">{bathrooms}</b></div>
                <input type="range" min={0.5} max={6} step={0.5} value={bathrooms} onChange={(e) => setBathrooms(+e.target.value)} className="w-full accent-teal-600 cursor-pointer" />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs"><span className="font-semibold text-slate-600">Min Nights</span><b className="tabular-nums text-slate-900">{minNights}d</b></div>
                <select value={minNights} onChange={(e) => setMinNights(+e.target.value)} className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold">
                  {[1, 2, 3, 7, 28, 30].map((v) => <option key={v} value={v}>{v >= 28 ? `${v}d (Long-Term)` : `${v} night${v > 1 ? 's' : ''}`}</option>)}
                </select>
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs"><span className="font-semibold text-slate-600">CBD Dist.</span><b className="tabular-nums text-slate-900">{cbdKm.toFixed(1)} km</b></div>
                <input type="range" min={0.2} max={20} step={0.1} value={cbdKm} onChange={(e) => setCbdKm(+e.target.value)} className="w-full accent-[#1B365D] cursor-pointer" />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs"><span className="font-semibold text-slate-600">Rail Dist.</span><b className="tabular-nums text-slate-900">{railKm.toFixed(2)} km</b></div>
                <input type="range" min={0.05} max={10} step={0.05} value={railKm} onChange={(e) => setRailKm(+e.target.value)} className="w-full accent-[#1B365D] cursor-pointer" />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs"><span className="font-semibold text-slate-600">Host Units</span><b className="tabular-nums text-slate-900">{hostSize}</b></div>
                <select value={hostSize} onChange={(e) => setHostSize(+e.target.value)} className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold">
                  <option value={1}>1 (Solo Host)</option>
                  <option value={5}>5 (Boutique Multi)</option>
                  <option value={15}>15 (Commercial)</option>
                  <option value={50}>50 (Large Operator)</option>
                </select>
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs"><span className="font-semibold text-slate-600">Host Tenure</span><b className="tabular-nums text-slate-900">{tenure} yrs</b></div>
                <input type="range" min={0} max={12} step={0.5} value={tenure} onChange={(e) => setTenure(+e.target.value)} className="w-full accent-[#1B365D] cursor-pointer" />
              </div>
            </div>

            {/* Row 3: Amenity Toggle Chips */}
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <Sliders className="h-3 w-3 text-teal-600" /> Amenity Bundle (Click to Toggle)
              </div>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['pool', 'Swimming Pool'],
                    ['kitchen', 'Full Kitchen'],
                    ['gym', 'Gym / Fitness'],
                    ['elevator', 'Elevator'],
                    ['selfCheckin', 'Self Check-in'],
                    ['washer', 'Washer'],
                    ['workspace', 'Workspace'],
                    ['sauna', 'Sauna / Hot Tub'],
                  ] as [keyof typeof amen, string][]
                ).map(([k, lbl]) => {
                  const on = amen[k];
                  return (
                    <button
                      key={k}
                      onClick={() => setAmen((a) => ({ ...a, [k]: !a[k] }))}
                      className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        on
                          ? 'border-teal-600 bg-teal-600 text-white shadow-xs'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <CheckCircle2 className={`h-3.5 w-3.5 ${on ? 'text-teal-100' : 'text-slate-300'}`} />
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Live Prediction Output & Decision Path Trace (4 cols) */}
          <div className="flex flex-col justify-between rounded-2xl border-2 border-teal-600/80 bg-gradient-to-br from-teal-50/70 via-white to-blue-50/70 p-4 lg:col-span-4">
            <div className="text-center">
              <div className="inline-flex items-center gap-1 rounded-full bg-teal-600/10 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-teal-800">
                <Sparkles className="h-3 w-3" /> Recommended Launch Rate
              </div>
              <div className="mt-1.5 text-4xl font-extrabold tracking-tight text-[#1B365D] tabular-nums">
                ฿{inference.predThb.toLocaleString()}
                <span className="text-sm font-semibold text-slate-500"> / night</span>
              </div>
              <div className="mt-1 text-xs font-medium text-slate-600 tabular-nums">
                <b className={vsDistPct >= 0 ? 'text-teal-700' : 'text-amber-700'}>
                  {vsDistPct >= 0 ? '+' : ''}
                  {vsDistPct.toFixed(1)}%
                </b>{' '}
                vs. {district} median (฿{dInfo.med_p.toLocaleString()}) · Leaf n = {inference.leafSamples}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-slate-200/90 bg-white p-2.5">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Scenario: Low (−10%)</div>
                  <div className="text-base font-extrabold text-teal-700 tabular-nums">฿{monsoonRate.toLocaleString()}</div>
                </div>
                <div className="border-l border-slate-100">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Scenario: Peak (+15%)</div>
                  <div className="text-base font-extrabold text-[#E05A47] tabular-nums">฿{coolPeakRate.toLocaleString()}</div>
                </div>
              </div>
              <div className="mt-1.5 text-[10px] text-slate-400">
                Illustrative seasonal scenarios · Unadjusted exp(ŷ) asking-rate estimate
              </div>
            </div>

            {/* White-Box Decision Tree Path Trace */}
            <div className="mt-3 rounded-xl border border-slate-200/80 bg-white/90 p-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                <span>Live Decision Rule Trace ({inference.path.length} splits)</span>
                <span className="text-teal-700">Interpretable Rules</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {inference.path.slice(0, 6).map((step, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-medium text-slate-700"
                    title={`Node median after split: ฿${step.nodePriceThb.toLocaleString()}`}
                  >
                    <span className="font-bold text-[#1B365D]">{step.feature}</span> {step.condition}
                  </span>
                ))}
                {inference.path.length > 6 && (
                  <span className="rounded-md bg-teal-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-teal-800">
                    +{inference.path.length - 6} finer splits → ฿{inference.predThb.toLocaleString()}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* PREDICTIVE DIAGNOSTICS ROW (3 ECharts) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
                Chart 6 · Predicted vs. Actual (y = x)
              </div>
              <div className="text-xs text-slate-500">Hold-out test set (฿0–฿12k zoom)</div>
            </div>
            <select
              value={scatterRoom}
              onChange={(e) => setScatterRoom(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 cursor-pointer"
            >
              <option value="ALL">All Room Types</option>
              <option value="Entire home/apt">Entire home/apt</option>
              <option value="Private room">Private room</option>
              <option value="Hotel room">Hotel room</option>
              <option value="Shared room">Shared room</option>
            </select>
          </div>
          <EChart option={pvaOption} height={310} />
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
            Chart 7 · Top 10 Logical Price Drivers
          </div>
          <div className="mb-1.5 text-xs text-slate-500">
            Top 6 features explain 79.7% of Decision Tree splits
          </div>
          <EChart option={fiOption} height={310} />
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
            Chart 8 · Chapter 6 Model MAE Benchmark
          </div>
          <div className="mb-1.5 text-xs text-slate-500">
            Hold-out test MAE in THB (lower is better; 80/20 split)
          </div>
          <EChart option={modOption} height={310} />
        </div>
      </div>
    </div>
  );
}
