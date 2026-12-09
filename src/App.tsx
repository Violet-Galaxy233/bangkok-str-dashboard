import { useEffect, useState } from 'react';
import { BarChart3, Cpu, ShieldCheck } from 'lucide-react';
import type { DashboardBundle, DTTreeModel } from './types';
import { DescriptiveView } from './components/DescriptiveView';
import { PredictiveView } from './components/PredictiveView';

export function App() {
  const initialPage = new URLSearchParams(window.location.search).get('page') === '2' ? 2 : 1;
  const [page, setPage] = useState<1 | 2>(initialPage);
  const [data, setData] = useState<DashboardBundle | null>(null);
  const [treeModel, setTreeModel] = useState<DTTreeModel | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch('./data/dashboard_data.json').then((r) => {
        if (!r.ok) throw new Error(`Failed loading dashboard_data.json (${r.status})`);
        return r.json();
      }),
      fetch('./data/dt_tree.json').then((r) => {
        if (!r.ok) throw new Error(`Failed loading dt_tree.json (${r.status})`);
        return r.json();
      }),
    ])
      .then(([dash, tree]) => {
        setData(dash as DashboardBundle);
        setTreeModel(tree as DTTreeModel);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  const headline =
    page === 1
      ? 'Bangkok Short-Term Rentals: Core-Rail Proximity (≤0.5 km) Exhibits a +46.1% Higher Median Asking Price, Yet 36.3% of Supply Is Low-Activity Commercial Inventory'
      : 'Pre-Launch Decision Tree Cuts Nightly Asking-Price MAE by 42.5% (฿679 vs. ฿1,182 Median Baseline) Using 31 Pre-Launch Features';

  return (
    <div className="min-h-screen bg-slate-50/90 text-slate-900">
      {/* Sticky Modern Executive Header */}
      <header className="sticky top-0 z-[600] border-b border-slate-800/40 bg-gradient-to-r from-[#14294A] via-[#1B365D] to-[#1D446B] text-white shadow-md">
        <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-4 px-5 py-3.5">
          <div className="max-w-4xl">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-sky-200/95">
              <span className="rounded-md bg-white/10 px-2 py-0.5 tracking-wide uppercase">
                CSC4600 Data Mining · UPM
              </span>
              <span>Stakeholder: Regional Revenue &amp; Acquisition Manager</span>
              <span className="hidden sm:inline-flex items-center gap-1 rounded-md bg-teal-500/20 px-2 py-0.5 text-teal-200">
                <ShieldCheck className="h-3 w-3" /> PDPA 2010 Certified
              </span>
            </div>
            <h1 className="mt-1 text-base font-extrabold tracking-tight text-white sm:text-[1.18rem] leading-snug">
              {headline}
            </h1>
          </div>

          <nav className="flex items-center gap-1.5 rounded-xl bg-white/10 p-1 backdrop-blur-sm border border-white/15">
            <button
              onClick={() => setPage(1)}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                page === 1
                  ? 'bg-teal-500 text-white shadow-sm'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Page 1 · Market Explorer
            </button>
            <button
              onClick={() => setPage(2)}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                page === 2
                  ? 'bg-teal-500 text-white shadow-sm'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Cpu className="h-3.5 w-3.5" />
              Page 2 · Predictive Pricing
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1480px] px-5 py-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-800">
            Error loading dashboard data: {error}
          </div>
        )}

        {!data || !treeModel ? (
          <div className="flex h-[65vh] flex-col items-center justify-center gap-3 text-slate-500">
            <div className="h-9 w-9 animate-spin rounded-full border-4 border-slate-200 border-t-teal-600" />
            <div className="text-sm font-semibold">Loading 28,419 Bangkok listings &amp; 31-feature pricing engine...</div>
          </div>
        ) : page === 1 ? (
          <DescriptiveView data={data} />
        ) : (
          <PredictiveView data={data} treeModel={treeModel} />
        )}

        <footer className="mt-6 border-t border-slate-200 pt-3 pb-4 text-center text-[11.5px] text-slate-500">
          CSC4600 Data Mining Pair Assignment · Primary Data: Inside Airbnb Bangkok (Sep 2026, CC BY 4.0) · Integrated External Sources: BMA/DOPA 50 Districts &amp; 119 Core BTS/MRT/ARL Rail Hubs (CC0-1.0) · Zero Individual Coordinates (PDPA 2010 Compliant).
        </footer>
      </main>
    </div>
  );
}
export default App;
