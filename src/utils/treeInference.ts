import type { DTTreeModel } from '../types';

export interface DecisionStep {
  feature: string;
  condition: string;
  nodePriceThb: number;
}

export interface InferenceResult {
  predLog: number;
  predThb: number;
  leafSamples: number;
  path: DecisionStep[];
}

const PRETTY_NAME: Record<string, string> = {
  accommodates: 'Guest Capacity',
  bathrooms_num: 'Bathrooms',
  bedrooms_clean: 'Bedrooms',
  beds: 'Beds',
  is_shared_bath: 'Shared Bath',
  dist_cbd_km: 'CBD Distance (km)',
  dist_nearest_rail_km: 'Rail Distance (km)',
  rail_stations_within_1km: 'Rail Hubs ≤1km',
  district_listings_per_km2: 'District Density (/km²)',
  pop_density_per_km2: 'Pop Density (/km²)',
  amenity_count: 'Amenity Count',
  has_pool: 'Swimming Pool',
  has_gym: 'Gym',
  has_elevator: 'Elevator',
  has_self_checkin: 'Self Check-in',
  has_kitchen: 'Kitchen',
  has_washer: 'Washer',
  has_parking: 'Parking',
  has_workspace: 'Workspace',
  has_balcony: 'Balcony',
  has_sauna_or_hottub: 'Sauna/Hot Tub',
  minimum_nights_clean: 'Min Nights',
  is_long_term_min: 'Long-Term (≥28d)',
  host_is_superhost_bin: 'Superhost',
  host_tenure_years: 'Host Tenure (yrs)',
  log_host_listings: 'log(Host Portfolio)',
};

function formatFeatureCondition(rawName: string, thresh: number, wentLeft: boolean): { feature: string; condition: string } {
  if (rawName.startsWith('room_type_')) {
    const val = rawName.replace('room_type_', '');
    return { feature: 'Room Type', condition: wentLeft ? `≠ ${val}` : `= ${val}` };
  }
  if (rawName.startsWith('property_group_')) {
    const val = rawName.replace('property_group_', '');
    return { feature: 'Property', condition: wentLeft ? `≠ ${val}` : `= ${val}` };
  }
  if (rawName.startsWith('district_bma_')) {
    const val = rawName.replace('district_bma_', '');
    return { feature: 'District', condition: wentLeft ? `≠ ${val}` : `= ${val}` };
  }
  if (rawName.startsWith('bma_urban_zone_')) {
    const val = rawName.replace('bma_urban_zone_', '');
    return { feature: 'Urban Zone', condition: wentLeft ? `≠ ${val}` : `= ${val}` };
  }
  if (rawName.startsWith('nearest_rail_system_')) {
    const val = rawName.replace('nearest_rail_system_', '');
    return { feature: 'Rail System', condition: wentLeft ? `≠ ${val}` : `= ${val}` };
  }
  const label = PRETTY_NAME[rawName] || rawName;
  if (rawName.startsWith('has_') || rawName.startsWith('is_') || rawName === 'host_is_superhost_bin') {
    return { feature: label, condition: wentLeft ? 'No' : 'Yes' };
  }
  return {
    feature: label,
    condition: `${wentLeft ? '≤' : '>'} ${Number(thresh.toFixed(2))}`,
  };
}

export function predictWithExactTree(
  model: DTTreeModel,
  numInput: Record<string, number>,
  catInput: Record<string, string>
): InferenceResult {
  const vec: number[] = [];
  for (const col of model.num_cols) {
    vec.push(numInput[col] ?? 0);
  }
  for (const col of model.cat_cols) {
    const val = catInput[col] ?? '';
    const cats = model.cat_categories[col] || [];
    for (const c of cats) {
      vec.push(val === c ? 1.0 : 0.0);
    }
  }

  let node = 0;
  const path: DecisionStep[] = [];
  while (model.children_left[node] !== -1) {
    const fIdx = model.feature[node];
    const thresh = model.threshold[node];
    const wentLeft = vec[fIdx] <= thresh;
    const nextNode = wentLeft ? model.children_left[node] : model.children_right[node];
    const { feature, condition } = formatFeatureCondition(model.feature_names[fIdx], thresh, wentLeft);
    path.push({
      feature,
      condition,
      nodePriceThb: Math.round(Math.exp(model.value[nextNode])),
    });
    node = nextNode;
  }

  const predLog = model.value[node];
  return {
    predLog,
    predThb: Math.round(Math.exp(predLog)),
    leafSamples: model.n_node_samples[node],
    path,
  };
}
