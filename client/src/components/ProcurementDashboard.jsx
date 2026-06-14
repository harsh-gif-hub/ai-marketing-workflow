import { useState, useEffect, useCallback, useRef } from 'react';
import {
  AlertTriangle,
  Package,
  RefreshCw,
  Zap,
  Activity,
  TrendingDown,
  Loader2,
  ShieldAlert,
  CheckCircle2,
  Download,
  FastForward,
  X
} from 'lucide-react';
import {
  fetchInventory,
  fetchProcurementAlerts,
  forecastProduct
} from '../services/procurementApi';

/* ── urgency badge helper ────────────────────────────── */
const urgencyConfig = {
  critical: {
    bg: 'bg-red-50',
    text: 'text-red-700',
    ring: 'ring-red-200',
    icon: ShieldAlert,
    label: 'CRITICAL'
  },
  medium: {
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    ring: 'ring-amber-200',
    icon: AlertTriangle,
    label: 'MEDIUM'
  },
  low: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    ring: 'ring-emerald-200',
    icon: CheckCircle2,
    label: 'LOW'
  }
};

function UrgencyBadge({ status }) {
  const cfg = urgencyConfig[status] || urgencyConfig.low;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${cfg.bg} ${cfg.text} ${cfg.ring}`}
    >
      <cfg.icon className="h-3 w-3" />
      {cfg.label}
    </span>
  );
}

/* ── stock level bar ─────────────────────────────────── */
function StockBar({ current, max }) {
  const pct = max > 0 ? Math.min((current / max) * 100, 100) : 0;
  let color = 'bg-emerald-500';
  if (pct <= 15) color = 'bg-red-500';
  else if (pct <= 40) color = 'bg-amber-500';

  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-20 rounded-full bg-slate-200">
        <div
          className={`h-2 rounded-full transition-all ${color}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-xs tabular-nums text-slate-500">{current}</span>
    </div>
  );
}

/* ── main component ──────────────────────────────────── */
function ProcurementDashboard() {
  const [activeTab, setActiveTab] = useState('inventory');
  const [products, setProducts] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(true);
  const [isLoadingAlerts, setIsLoadingAlerts] = useState(true);
  const [forecastingId, setForecastingId] = useState('');
  
  // Bulk processing states
  const [isBulkForecasting, setIsBulkForecasting] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({ current: 0, total: 0 });
  const [isForcingFallback, setIsForcingFallback] = useState(false);
  const forceFallbackRef = useRef(false);

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const sortAlerts = (arr) => {
    const priority = { critical: 1, medium: 2, low: 3 };
    return [...arr].sort((a, b) => {
      const pA = priority[a.urgencyStatus] || 4;
      const pB = priority[b.urgencyStatus] || 4;
      if (pA !== pB) return pA - pB;
      if (a.predictedDaysRemaining !== b.predictedDaysRemaining) {
        return a.predictedDaysRemaining - b.predictedDaysRemaining;
      }
      return new Date(b.updatedAt) - new Date(a.updatedAt);
    });
  };

  const handleExportJSON = () => {
    const dataStr = JSON.stringify(alerts, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `shortage-alerts-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const loadProducts = useCallback(async () => {
    try {
      setIsLoadingProducts(true);
      setError('');
      const res = await fetchInventory();
      setProducts(res.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoadingProducts(false);
    }
  }, []);

  const loadAlerts = useCallback(async () => {
    try {
      setIsLoadingAlerts(true);
      setError('');
      const res = await fetchProcurementAlerts();
      setAlerts(res.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoadingAlerts(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
    loadAlerts();
  }, [loadProducts, loadAlerts]);

  const handleForecast = async (productId) => {
    try {
      setForecastingId(productId);
      setError('');
      setSuccessMsg('');
      await forecastProduct(productId);
      setSuccessMsg('Forecast complete — alert generated.');
      await loadAlerts();
      setActiveTab('alerts');
    } catch (err) {
      setError(err.message);
    } finally {
      setForecastingId('');
    }
  };

  const handleAnswerNow = () => {
    forceFallbackRef.current = true;
    setIsForcingFallback(true);
  };

  const handleBulkForecast = async () => {
    try {
      setIsBulkForecasting(true);
      setIsForcingFallback(false);
      forceFallbackRef.current = false;
      setError('');
      setSuccessMsg('');
      setBulkProgress({ current: 0, total: products.length });

      const generatedAlerts = [];
      const chunkSize = 3; // Reduced to 3 to prevent API rate limits

      for (let i = 0; i < products.length; i += chunkSize) {
        // Answer Now was pressed — fire all remaining as math fallback concurrently
        if (forceFallbackRef.current) {
          const remaining = products.slice(i);
          const fallbackResults = await Promise.all(
            remaining.map(async (product) => {
              try {
                const res = await forecastProduct(product._id, true);
                return res.data || null;
              } catch {
                return null;
              }
            })
          );
          generatedAlerts.push(...fallbackResults.filter(Boolean));
          setBulkProgress({ current: products.length, total: products.length });
          break;
        }

        const chunk = products.slice(i, i + chunkSize);
        const chunkPromises = chunk.map(async (product) => {
          try {
            const res = await forecastProduct(product._id, false);
            return res.data || null;
          } catch {
            return null;
          }
        });

        const chunkResults = await Promise.all(chunkPromises);
        generatedAlerts.push(...chunkResults.filter(Boolean));

        setBulkProgress({ current: Math.min(i + chunkSize, products.length), total: products.length });

        // 1500ms cooldown between chunks to avoid rate-limit
        if (i + chunkSize < products.length && !forceFallbackRef.current) {
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }
      }

      setSuccessMsg('Bulk forecast complete.');
      
      // Update UI with sorted results (avoiding loadAlerts to preserve local fallbacks)
      setAlerts(prev => {
        // Merge new with old, favoring new by productId
        const map = new Map(prev.map(a => [a.productId, a]));
        generatedAlerts.forEach(a => map.set(a.productId, a));
        return sortAlerts(Array.from(map.values()));
      });
      
      setActiveTab('alerts');
    } catch (err) {
      setError(err.message);
    } finally {
      setIsBulkForecasting(false);
      setIsForcingFallback(false);
    }
  };

  const criticalCount = alerts.filter((a) => a.urgencyStatus === 'critical').length;
  const mediumCount = alerts.filter((a) => a.urgencyStatus === 'medium').length;
  const maxStock = Math.max(...products.map((p) => p.stock || 0), 1);

  return (
    <section
      id="procurement-dashboard"
      className="mt-8 rounded-md border border-line bg-white shadow-panel"
    >
      {/* ── Header ───────────────────────────── */}
      <div className="flex flex-col gap-3 border-b border-line px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-2">
          <Activity className="h-5 w-5 text-teal" />
          <div>
            <h2 className="text-base font-semibold text-ink">
              Procurement &amp; Shortage Analytics
            </h2>
            <p className="text-sm text-slate-500">Workflow 3 — Inventory forecasting</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {criticalCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 ring-1 ring-red-200">
              <ShieldAlert className="h-3 w-3" />
              {criticalCount} critical
            </span>
          )}
          {mediumCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
              <AlertTriangle className="h-3 w-3" />
              {mediumCount} medium
            </span>
          )}
          {isBulkForecasting && !isForcingFallback && (
            <button
              type="button"
              onClick={handleAnswerNow}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-3 text-sm font-medium text-amber-700 transition hover:bg-amber-100 hover:text-amber-800"
            >
              <FastForward className="h-4 w-4" />
              Answer Now
            </button>
          )}

          <button
            type="button"
            onClick={handleBulkForecast}
            disabled={isBulkForecasting || products.length === 0}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-teal px-3 text-sm font-medium text-white transition hover:bg-teal/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isBulkForecasting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Zap className="h-4 w-4" />
            )}
            {isBulkForecasting ? `Analyzing... (${bulkProgress.current}/${bulkProgress.total})` : 'Forecast All'}
          </button>
        </div>
      </div>

      {/* ── Tabs ─────────────────────────────── */}
      <div className="flex border-b border-line">
        <button
          type="button"
          onClick={() => setActiveTab('inventory')}
          className={`flex items-center gap-2 px-4 py-3 text-sm font-medium transition ${
            activeTab === 'inventory'
              ? 'border-b-2 border-teal text-teal'
              : 'text-slate-500 hover:text-ink'
          }`}
        >
          <Package className="h-4 w-4" />
          Inventory ({products.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('alerts')}
          className={`flex items-center gap-2 px-4 py-3 text-sm font-medium transition ${
            activeTab === 'alerts'
              ? 'border-b-2 border-teal text-teal'
              : 'text-slate-500 hover:text-ink'
          }`}
        >
          <AlertTriangle className="h-4 w-4" />
          Shortage Alerts ({alerts.length})
        </button>
      </div>

      {/* ── Feedback messages ────────────────── */}
      <div className="px-4 sm:px-6">
        {error && (
          <div className="mt-4 flex items-center justify-between rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{error}</span>
            <button onClick={() => setError('')} className="ml-3 text-red-500 hover:text-red-900 transition-colors">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        {successMsg && (
          <div className="mt-4 flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            <span>{successMsg}</span>
            <button onClick={() => setSuccessMsg('')} className="ml-3 text-emerald-500 hover:text-emerald-900 transition-colors">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* ── Inventory Tab ────────────────────── */}
      {activeTab === 'inventory' && (
        <div className="p-4 sm:p-6">
          {isLoadingProducts ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="flex items-center gap-4">
                  <div className="h-4 w-40 animate-pulse rounded bg-slate-200" />
                  <div className="h-4 w-20 animate-pulse rounded bg-slate-200" />
                  <div className="h-4 w-24 animate-pulse rounded bg-slate-200" />
                </div>
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Package className="mb-3 h-12 w-12 text-slate-300" />
              <h3 className="text-sm font-medium text-ink">No Products Found</h3>
              <p className="mt-1 text-sm text-slate-500">
                Run <code className="rounded bg-slate-100 px-1 py-0.5 text-xs font-mono">npm run seed:inventory</code> to populate inventory data.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-line">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-slate-500">
                      Product
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-slate-500">
                      SKU
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-slate-500">
                      Category
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-slate-500">
                      Stock Level
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-slate-500">
                      Price
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase text-slate-500">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line bg-white">
                  {products.map((product) => (
                    <tr key={product._id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-sm font-medium text-ink">
                        {product.name || '—'}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">
                        {product.sku || '—'}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {product.category || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <StockBar current={product.stock || 0} max={maxStock} />
                      </td>
                      <td className="px-4 py-3 text-sm tabular-nums text-slate-600">
                        ${product.price?.toFixed(2) || '0.00'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleForecast(product._id)}
                          disabled={forecastingId === product._id || isBulkForecasting}
                          className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-line px-2.5 text-xs font-medium transition hover:border-teal hover:text-teal disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {forecastingId === product._id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <TrendingDown className="h-3.5 w-3.5" />
                          )}
                          Forecast
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── Alerts Tab ────────────────────────── */}
      {activeTab === 'alerts' && (
        <div className="p-4 sm:p-6">
          <div className="mb-4 flex items-center justify-end gap-3">
            {alerts.length > 0 && (
              <button
                type="button"
                onClick={handleExportJSON}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-line px-2.5 text-xs font-medium transition hover:border-slate-300 hover:text-ink"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON
              </button>
            )}
            <button
              type="button"
              onClick={loadAlerts}
              disabled={isLoadingAlerts || isBulkForecasting}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-line px-2.5 text-xs font-medium transition hover:border-teal hover:text-teal disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoadingAlerts ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>
          </div>

          {isLoadingAlerts ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-36 animate-pulse rounded-lg border border-line bg-slate-100"
                />
              ))}
            </div>
          ) : alerts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <CheckCircle2 className="mb-3 h-12 w-12 text-emerald-300" />
              <h3 className="text-sm font-medium text-ink">All Clear</h3>
              <p className="mt-1 text-sm text-slate-500">
                No shortage alerts. Run a forecast to analyze inventory.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {alerts.map((alert, index) => (
                <div
                  key={alert._id || index}
                  className={`rounded-lg border p-4 ${
                    alert.urgencyStatus === 'critical'
                      ? 'border-red-200 bg-red-50/50'
                      : alert.urgencyStatus === 'medium'
                      ? 'border-amber-200 bg-amber-50/50'
                      : 'border-line bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">
                        {alert.productName || `Product ${alert.productId}`}
                      </p>
                    </div>
                    <UrgencyBadge status={alert.urgencyStatus} />
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-slate-500">Stock</span>
                      <p className="font-semibold tabular-nums text-ink">
                        {alert.currentStock} units
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Days Left</span>
                      <p className="font-semibold tabular-nums text-ink">
                        {alert.predictedDaysRemaining === 999 ? '999+' : alert.predictedDaysRemaining} days
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 border-t border-line/50 pt-2">
                    <p className="text-xs italic text-slate-500">{alert.aiReasoning}</p>
                    {alert.source && (
                      <p className="mt-1 text-[10px] font-medium uppercase tracking-wide text-slate-400">
                        via {alert.source}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export default ProcurementDashboard;
