export interface RailStation {
  complex_id: string;
  name: string;
  lat: number;
  lon: number;
  sys: 'BTS' | 'MRT' | 'ARL' | string;
  lines: string;
}

export interface DistrictMeta {
  zone: 'Inner Core' | 'Middle Ring' | 'Outer Suburban' | string;
  area: number;
  pop: number;
  pop_dens: number;
  n: number;
  dens: number;
  med_p: number;
  mean_p: number;
  comm: number;
  sh: number;
  lt: number;
  occ: number;
  rat: number;
  rail: number;
  cbd: number;
}

export interface KMeansSegment {
  persona: string;
  short: string;
  n: number;
  share: number;
  price: number;
  occ: number;
  amen: number;
  rail: number;
  comm: number;
}

export interface AmenityItem {
  name: string;
  prem1br: number;
  premStrict: number;
  pen: number;
  cleanDelta: number;
  valDelta: number;
}

export interface FeatureImp {
  name: string;
  pct: number;
}

export interface ModelMetric {
  name: string;
  mae: number;
  r2: number;
  thb_r2: number;
  red: number;
}

// Micro-aggregated row tuple:
// [0:dist, 1:zone, 2:roomType, 3:hostTier, 4:stayPolicy, 5:wBand, 6:n, 7:pSum, 8:pMed, 9:occMed, 10:railMed, 11:shSum, 12:revSum, 13:ratSum, 14:ratN]
export type MicroRecord = [
  string, string, string, string, string, number,
  number, number, number, number, number, number, number, number, number
];

// Test prediction tuple: [roomType, zone, district, actual, predDt, absErr]
export type TestPredRecord = [string, string, string, number, number, number];

export interface DashboardBundle {
  geojson: GeoJSON.FeatureCollection;
  rail: RailStation[];
  records: MicroRecord[];
  exact_global: {
    n: number;
    med_price: number;
    mean_price: number;
    q25: number;
    q75: number;
    comm_pct: number;
    lt_pct: number;
    sh_pct: number;
    st_med: number;
    lt_med: number;
    med_occ: number;
    med_rat: number;
    walk_meds: number[];
  };
  dist_meta: Record<string, DistrictMeta>;
  ts: { ym: string[]; cnt: number[] };
  km: KMeansSegment[];
  am: AmenityItem[];
  tp: TestPredRecord[];
  fi: FeatureImp[];
  mod: ModelMetric[];
}

export interface DTTreeModel {
  num_cols: string[];
  cat_cols: string[];
  cat_categories: Record<string, string[]>;
  feature_names: string[];
  children_left: number[];
  children_right: number[];
  feature: number[];
  threshold: number[];
  value: number[];
  n_node_samples: number[];
}

export type MapMetricKey = 'dens' | 'med_p' | 'comm' | 'n';

export interface FilterState {
  zone: string;
  district: string; // 'ALL' or specific BMA district
  roomType: string;
  hostTier: string;
  stayPolicy: string;
}
