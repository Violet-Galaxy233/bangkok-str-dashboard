# Bangkok Short-Term Rental Analytics Dashboard

Interactive two-page analytics and cold-start pricing dashboard for Bangkok short-term rental listings (Inside Airbnb Bangkok Sep 2026 + BMA 50 Districts + 119 Core BTS/MRT/ARL Rail Hubs).

## Pages
- **Page 1 — Market Explorer:** Clickable 50-district Bangkok choropleth map (Leaflet + Esri Light Gray basemap + Offline Vector toggle + 119 core rail complexes, zero individual listing coordinates for PDPA compliance), global filters, live summary breakdown, and Apache ECharts visualizations.
- **Page 2 — Predictive Pricing Studio:** Live in-browser execution of our 31-feature pre-launch Decision Tree regressor (`public/data/dt_tree.json`, `< 0.1 ms` inference) with an inspectable decision-rule trace, hold-out evaluation diagnostics, and model comparison benchmark.

## Local Development
```bash
npm install
npm run dev
```

## Production Build
```bash
npm run build
```
