import React, { useEffect, useMemo, useState } from "react";
import {
  LayoutDashboard,
  Warehouse,
  Store,
  Calculator,
  Boxes,
  Truck,
  Plus,
  Trash2,
  RotateCcw,
  Printer,
  Menu,
  X,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
  Package,
  Wallet,
  Activity,
  ChevronRight,
  Database,
  Grid3X3,
  BookOpen,
  RefreshCw,
} from "lucide-react";

// ======================================================
// 1. DEFAULT DATA & HELPERS
// ======================================================

const DEFAULT_DATA = {
  warehouses: [
    { id: 1, name: "Gudang A", capacity: 120 },
    { id: 2, name: "Gudang B", capacity: 100 },
  ],
  stores: [
    { id: 1, name: "Toko 1", demand: 80 },
    { id: 2, name: "Toko 2", demand: 70 },
    { id: 3, name: "Toko 3", demand: 60 },
  ],
  costs: [
    [4000, 6000, 8000],
    [5000, 3000, 4500],
  ],
};

const STORAGE_KEY = "smart-distribution-v1";

const uid = () => Date.now() + Math.floor(Math.random() * 100000);

const number = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

const currency = (value) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value || 0);

const fmt = (value) =>
  new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(value || 0);

function loadData() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return DEFAULT_DATA;

    const data = JSON.parse(saved);

    if (
      !Array.isArray(data.warehouses) ||
      !Array.isArray(data.stores) ||
      !Array.isArray(data.costs) ||
      !data.warehouses.length ||
      !data.stores.length
    )
      return DEFAULT_DATA;

    const warehouses = data.warehouses.map((w, i) => ({
      id: w.id ?? i + 1,
      name: String(w.name || `Gudang ${i + 1}`),
      capacity: number(w.capacity),
    }));

    const stores = data.stores.map((s, i) => ({
      id: s.id ?? i + 1,
      name: String(s.name || `Toko ${i + 1}`),
      demand: number(s.demand),
    }));

    const costs = warehouses.map((_, i) =>
      stores.map((__, j) => number(data.costs?.[i]?.[j])),
    );

    return { warehouses, stores, costs };
  } catch {
    return DEFAULT_DATA;
  }
}

const dummyData = () => ({
  warehouses: [
    { id: uid(), name: "Gudang Jakarta", capacity: 150 },
    { id: uid(), name: "Gudang Bandung", capacity: 120 },
    { id: uid(), name: "Gudang Surabaya", capacity: 100 },
  ],
  stores: [
    { id: uid(), name: "Toko Bekasi", demand: 90 },
    { id: uid(), name: "Toko Bogor", demand: 80 },
    { id: uid(), name: "Toko Malang", demand: 110 },
  ],
  costs: [
    [3000, 5000, 9000],
    [4000, 2500, 7000],
    [8500, 6500, 2000],
  ],
});

// ======================================================
// 2. MINIMUM COST FLOW OPTIMIZATION
// Successive Shortest Augmenting Path
// ======================================================

function optimizeDistribution(warehouses, stores, costs) {
  const m = warehouses.length;
  const n = stores.length;

  const supply = warehouses.map((w) => number(w.capacity));
  const demand = stores.map((s) => number(s.demand));

  const totalSupply = supply.reduce((a, b) => a + b, 0);
  const totalDemand = demand.reduce((a, b) => a + b, 0);

  // Residual graph:
  // source -> warehouses -> stores -> sink
  const source = 0;
  const warehouseStart = 1;
  const storeStart = 1 + m;
  const sink = 1 + m + n;
  const V = sink + 1;

  const graph = Array.from({ length: V }, () => []);
  const allocation = Array.from({ length: m }, () => Array(n).fill(0));

  function addEdge(from, to, cap, cost, route = null) {
    const forward = {
      to,
      rev: graph[to].length,
      cap,
      cost,
      originalCap: cap,
      route,
    };

    const backward = {
      to: from,
      rev: graph[from].length,
      cap: 0,
      cost: -cost,
      originalCap: 0,
      route: null,
    };

    graph[from].push(forward);
    graph[to].push(backward);
  }

  supply.forEach((value, i) => {
    addEdge(source, warehouseStart + i, value, 0);
  });

  const routeEdges = [];

  for (let i = 0; i < m; i++) {
    for (let j = 0; j < n; j++) {
      addEdge(
        warehouseStart + i,
        storeStart + j,
        Math.min(supply[i], demand[j]),
        number(costs[i]?.[j]),
        { i, j },
      );

      routeEdges.push({
        from: warehouseStart + i,
        to: storeStart + j,
        i,
        j,
      });
    }
  }

  demand.forEach((value, j) => {
    addEdge(storeStart + j, sink, value, 0);
  });

  let flow = 0;
  let totalCost = 0;
  let iterations = 0;

  // Bellman-Ford digunakan agar reverse edge
  // dengan biaya negatif dapat ditangani.
  while (iterations++ < 10000) {
    const dist = Array(V).fill(Infinity);
    const prevNode = Array(V).fill(-1);
    const prevEdge = Array(V).fill(-1);

    dist[source] = 0;

    for (let k = 0; k < V - 1; k++) {
      let changed = false;

      for (let u = 0; u < V; u++) {
        if (!Number.isFinite(dist[u])) continue;

        for (let e = 0; e < graph[u].length; e++) {
          const edge = graph[u][e];

          if (edge.cap > 1e-9 && dist[u] + edge.cost < dist[edge.to] - 1e-9) {
            dist[edge.to] = dist[u] + edge.cost;
            prevNode[edge.to] = u;
            prevEdge[edge.to] = e;
            changed = true;
          }
        }
      }

      if (!changed) break;
    }

    if (!Number.isFinite(dist[sink])) break;

    let amount = Infinity;

    for (let v = sink; v !== source; v = prevNode[v]) {
      if (prevNode[v] === -1) {
        amount = 0;
        break;
      }

      const edge = graph[prevNode[v]][prevEdge[v]];
      amount = Math.min(amount, edge.cap);
    }

    if (!Number.isFinite(amount) || amount <= 1e-9) break;

    for (let v = sink; v !== source; v = prevNode[v]) {
      const u = prevNode[v];
      const edge = graph[u][prevEdge[v]];

      edge.cap -= amount;
      graph[v][edge.rev].cap += amount;
    }

    flow += amount;
    totalCost += amount * dist[sink];
  }

  // Ambil alokasi akhir dari residual graph.
  routeEdges.forEach(({ from, to, i, j }) => {
    const edge = graph[from].find(
      (e) => e.to === to && e.route?.i === i && e.route?.j === j,
    );

    if (edge) {
      allocation[i][j] = edge.originalCap - edge.cap;
    }
  });

  const warehouseUsed = allocation.map((row) => row.reduce((a, b) => a + b, 0));

  const storeReceived = stores.map((_, j) =>
    allocation.reduce((sum, row) => sum + (row[j] || 0), 0),
  );

  const routes = [];

  allocation.forEach((row, i) => {
    row.forEach((qty, j) => {
      if (qty > 1e-9) {
        routes.push({
          warehouse: warehouses[i].name,
          store: stores[j].name,
          quantity: qty,
          unitCost: number(costs[i]?.[j]),
          subtotal: qty * number(costs[i]?.[j]),
        });
      }
    });
  });

  return {
    allocation,
    warehouseUsed,
    storeReceived,
    routes,
    totalSupply,
    totalDemand,
    totalCost,
    flow,
    totalUnmet: Math.max(0, totalDemand - flow),
    totalRemaining: Math.max(0, totalSupply - flow),
    balanced: Math.abs(totalSupply - totalDemand) < 1e-9,
    status:
      totalSupply < totalDemand
        ? "Defisit"
        : totalSupply > totalDemand
          ? "Surplus"
          : "Seimbang",
  };
}

// ======================================================
// 3. LINEAR ALGEBRA: DETERMINANT
// ======================================================

function determinant(matrix) {
  const n = matrix.length;

  if (!n || matrix.some((row) => row.length !== n)) return null;
  if (n === 1) return matrix[0][0];
  if (n === 2) {
    return matrix[0][0] * matrix[1][1] - matrix[0][1] * matrix[1][0];
  }

  let result = 0;

  for (let j = 0; j < n; j++) {
    const minor = matrix
      .slice(1)
      .map((row) => row.filter((_, index) => index !== j));

    result += (j % 2 === 0 ? 1 : -1) * matrix[0][j] * determinant(minor);
  }

  return result;
}

// ======================================================
// 4. GAUSS-JORDAN
// ======================================================

function gaussJordan(A, b) {
  const n = A.length;

  if (!n || A.some((row) => row.length !== n) || b.length !== n) {
    return { status: "invalid", solution: null };
  }

  const matrix = A.map((row, i) => [...row.map(Number), Number(b[i])]);

  for (let col = 0; col < n; col++) {
    let pivot = col;

    for (let row = col + 1; row < n; row++) {
      if (Math.abs(matrix[row][col]) > Math.abs(matrix[pivot][col]))
        pivot = row;
    }

    if (Math.abs(matrix[pivot][col]) < 1e-9) {
      return { status: "singular", solution: null };
    }

    [matrix[col], matrix[pivot]] = [matrix[pivot], matrix[col]];

    const divisor = matrix[col][col];

    for (let j = 0; j <= n; j++) {
      matrix[col][j] /= divisor;
    }

    for (let row = 0; row < n; row++) {
      if (row === col) continue;

      const factor = matrix[row][col];

      for (let j = 0; j <= n; j++) {
        matrix[row][j] -= factor * matrix[col][j];
      }
    }
  }

  return {
    status: "unique",
    solution: matrix.map((row) => row[n]),
    reduced: matrix,
  };
}

// ======================================================
// 5. CRAMER'S RULE
// ======================================================

function cramerRule(A, b) {
  const detA = determinant(A);

  if (detA === null || Math.abs(detA) < 1e-9) {
    return { status: "singular", detA, solution: null };
  }

  const solution = A.map((_, col) => {
    const replaced = A.map((row, i) =>
      row.map((value, j) => (j === col ? b[i] : value)),
    );

    return determinant(replaced) / detA;
  });

  return {
    status: "unique",
    detA,
    solution,
  };
}

// ======================================================
// 6. REUSABLE UI COMPONENTS
// ======================================================

function Card({ children, className = "" }) {
  return (
    <div
      className={`bg-white border border-slate-200 rounded-2xl shadow-sm ${className}`}
    >
      {children}
    </div>
  );
}

function SectionTitle({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
      <div className="flex items-start gap-3">
        <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
          <Icon size={21} />
        </div>
        <div>
          <h2 className="text-lg font-bold text-slate-800">{title}</h2>
          {description && (
            <p className="text-sm text-slate-500 mt-1">{description}</p>
          )}
        </div>
      </div>
      {action}
    </div>
  );
}

function KPI({ title, value, description, icon: Icon, color }) {
  return (
    <Card className="p-5 print-card">
      <div className="flex justify-between items-start gap-3">
        <div>
          <p className="text-sm text-slate-500 font-medium">{title}</p>
          <p className="text-xl sm:text-2xl font-bold text-slate-800 mt-2 break-words">
            {value}
          </p>
          <p className="text-xs text-slate-400 mt-2">{description}</p>
        </div>
        <div className={`p-3 rounded-xl ${color}`}>
          <Icon size={22} />
        </div>
      </div>
    </Card>
  );
}

function Progress({ value, total, color = "bg-indigo-500" }) {
  const percent =
    total > 0 ? Math.min(100, Math.max(0, (value / total) * 100)) : 0;

  return (
    <div className="w-full">
      <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${color}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="text-xs text-slate-500 mt-1.5">{fmt(percent)}%</p>
    </div>
  );
}

function Matrix({ values, label }) {
  return (
    <div className="min-w-0">
      <p className="font-semibold text-sm text-slate-700 mb-3">{label}</p>

      <div className="flex items-center gap-2 max-w-full">
        <span className="text-3xl font-light text-indigo-500">[</span>

        <div className="grid gap-2 min-w-0">
          {values.map((row, i) => (
            <div key={i} className="flex flex-wrap gap-2">
              {Array.isArray(row) ? (
                row.map((v, j) => (
                  <span
                    key={j}
                    className="min-w-10 px-2 py-2 rounded-lg bg-indigo-50 text-indigo-700 text-center text-sm font-semibold"
                  >
                    {fmt(v)}
                  </span>
                ))
              ) : (
                <span className="min-w-10 px-2 py-2 rounded-lg bg-indigo-50 text-indigo-700 text-center text-sm font-semibold">
                  {fmt(row)}
                </span>
              )}
            </div>
          ))}
        </div>

        <span className="text-3xl font-light text-indigo-500">]</span>
      </div>
    </div>
  );
}

// ======================================================
// 7. MAIN APPLICATION
// ======================================================

export default function App() {
  const [data, setData] = useState(loadData);
  const [activeTab, setActiveTab] = useState("dashboard");
  const [mobileMenu, setMobileMenu] = useState(false);

  const { warehouses, stores, costs } = data;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (error) {
      console.error("Gagal menyimpan data:", error);
    }
  }, [data]);

  const result = useMemo(
    () => optimizeDistribution(warehouses, stores, costs),
    [warehouses, stores, costs],
  );

  // Square-system demonstration uses Cx = demand.
  // This is a separate mathematical demonstration,
  // not the transportation allocation matrix.
  const squareMode = warehouses.length === stores.length;
  const squareResult = useMemo(() => {
    if (!squareMode) return null;

    const A = costs.map((row) => row.map(number));
    const b = stores.map((s) => number(s.demand));

    return {
      det: determinant(A),
      gauss: gaussJordan(A, b),
      cramer: cramerRule(A, b),
    };
  }, [squareMode, costs, stores]);

  // ----------------------------
  // DATA MANAGEMENT
  // ----------------------------

  function updateWarehouse(id, field, value) {
    setData((prev) => ({
      ...prev,
      warehouses: prev.warehouses.map((w) =>
        w.id === id
          ? { ...w, [field]: field === "capacity" ? number(value) : value }
          : w,
      ),
    }));
  }

  function updateStore(id, field, value) {
    setData((prev) => ({
      ...prev,
      stores: prev.stores.map((s) =>
        s.id === id
          ? { ...s, [field]: field === "demand" ? number(value) : value }
          : s,
      ),
    }));
  }

  function updateCost(i, j, value) {
    setData((prev) => ({
      ...prev,
      costs: prev.costs.map((row, ri) =>
        ri === i ? row.map((v, ci) => (ci === j ? number(value) : v)) : row,
      ),
    }));
  }

  function addWarehouse() {
    setData((prev) => ({
      ...prev,
      warehouses: [
        ...prev.warehouses,
        {
          id: uid(),
          name: `Gudang ${String.fromCharCode(65 + prev.warehouses.length)}`,
          capacity: 100,
        },
      ],
      costs: [...prev.costs, Array(prev.stores.length).fill(5000)],
    }));
  }

  function removeWarehouse(id) {
    if (warehouses.length <= 1) return;

    const index = warehouses.findIndex((w) => w.id === id);

    setData((prev) => ({
      ...prev,
      warehouses: prev.warehouses.filter((w) => w.id !== id),
      costs: prev.costs.filter((_, i) => i !== index),
    }));
  }

  function addStore() {
    setData((prev) => ({
      ...prev,
      stores: [
        ...prev.stores,
        {
          id: uid(),
          name: `Toko ${prev.stores.length + 1}`,
          demand: 50,
        },
      ],
      costs: prev.costs.map((row) => [...row, 5000]),
    }));
  }

  function removeStore(id) {
    if (stores.length <= 1) return;

    const index = stores.findIndex((s) => s.id === id);

    setData((prev) => ({
      ...prev,
      stores: prev.stores.filter((s) => s.id !== id),
      costs: prev.costs.map((row) => row.filter((_, j) => j !== index)),
    }));
  }

  function resetData() {
    if (!window.confirm("Reset seluruh data ke pengaturan awal?")) return;
    setData({
      warehouses: DEFAULT_DATA.warehouses.map((w) => ({ ...w, id: uid() })),
      stores: DEFAULT_DATA.stores.map((s) => ({ ...s, id: uid() })),
      costs: DEFAULT_DATA.costs.map((row) => [...row]),
    });
    setActiveTab("dashboard");
  }

  function useDummyData() {
    setData(dummyData());
    setActiveTab("dashboard");
  }

  // ----------------------------
  // NAVIGATION
  // ----------------------------

  const navigation = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "input", label: "Input Data", icon: Database },
    { id: "calculation", label: "Perhitungan", icon: Calculator },
    { id: "report", label: "Laporan", icon: Activity },
  ];

  function changeTab(tab) {
    setActiveTab(tab);
    setMobileMenu(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const usedPercent =
    result.totalSupply > 0 ? (result.flow / result.totalSupply) * 100 : 0;

  // ====================================================
  // 8. INPUT DATA PAGE
  // ====================================================

  function InputPage() {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row gap-3 justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-800">
              Input Data Distribusi
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Kelola gudang, toko, kapasitas, kebutuhan, dan biaya pengiriman.
            </p>
          </div>

          <button
            onClick={useDummyData}
            className="flex items-center justify-center gap-2 px-4 py-3 min-h-11 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold"
          >
            <RefreshCw size={17} />
            Isi Data Contoh
          </button>
        </div>

        {/* WAREHOUSE */}
        <Card className="p-4 sm:p-6">
          <SectionTitle
            icon={Warehouse}
            title="Data Gudang"
            description="Nama gudang dan kapasitas barang yang tersedia."
            action={
              <button
                onClick={addWarehouse}
                className="flex items-center gap-2 px-3 py-2.5 min-h-11 bg-indigo-50 text-indigo-700 rounded-xl text-sm font-semibold"
              >
                <Plus size={17} /> Tambah
              </button>
            }
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {warehouses.map((w, i) => (
              <div
                key={w.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50"
              >
                <div className="flex justify-between items-center mb-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Gudang {i + 1}
                  </span>
                  <button
                    onClick={() => removeWarehouse(w.id)}
                    disabled={warehouses.length <= 1}
                    className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg disabled:opacity-30"
                    title="Hapus gudang"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>

                <label className="text-xs text-slate-500">Nama Gudang</label>
                <input
                  value={w.name}
                  onChange={(e) =>
                    updateWarehouse(w.id, "name", e.target.value)
                  }
                  className="w-full min-h-11 mt-1 mb-3 px-3 rounded-lg border border-slate-200 bg-white outline-none focus:ring-2 focus:ring-indigo-300"
                />

                <label className="text-xs text-slate-500">
                  Kapasitas Barang (Unit)
                </label>
                <input
                  type="number"
                  min="0"
                  value={w.capacity}
                  onChange={(e) =>
                    updateWarehouse(w.id, "capacity", e.target.value)
                  }
                  className="w-full min-h-11 mt-1 px-3 rounded-lg border border-slate-200 bg-white outline-none focus:ring-2 focus:ring-indigo-300"
                />
              </div>
            ))}
          </div>
        </Card>

        {/* STORES */}
        <Card className="p-4 sm:p-6">
          <SectionTitle
            icon={Store}
            title="Data Toko"
            description="Nama toko dan jumlah barang yang dibutuhkan."
            action={
              <button
                onClick={addStore}
                className="flex items-center gap-2 px-3 py-2.5 min-h-11 bg-indigo-50 text-indigo-700 rounded-xl text-sm font-semibold"
              >
                <Plus size={17} /> Tambah
              </button>
            }
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {stores.map((s, i) => (
              <div
                key={s.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50"
              >
                <div className="flex justify-between items-center mb-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Toko {i + 1}
                  </span>
                  <button
                    onClick={() => removeStore(s.id)}
                    disabled={stores.length <= 1}
                    className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg disabled:opacity-30"
                    title="Hapus toko"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>

                <label className="text-xs text-slate-500">Nama Toko</label>
                <input
                  value={s.name}
                  onChange={(e) => updateStore(s.id, "name", e.target.value)}
                  className="w-full min-h-11 mt-1 mb-3 px-3 rounded-lg border border-slate-200 bg-white outline-none focus:ring-2 focus:ring-indigo-300"
                />

                <label className="text-xs text-slate-500">
                  Kebutuhan Barang (Unit)
                </label>
                <input
                  type="number"
                  min="0"
                  value={s.demand}
                  onChange={(e) => updateStore(s.id, "demand", e.target.value)}
                  className="w-full min-h-11 mt-1 px-3 rounded-lg border border-slate-200 bg-white outline-none focus:ring-2 focus:ring-indigo-300"
                />
              </div>
            ))}
          </div>
        </Card>

        {/* COST MATRIX */}
        <Card className="p-4 sm:p-6">
          <SectionTitle
            icon={Grid3X3}
            title="Matriks Biaya Distribusi (C)"
            description="Biaya pengiriman per unit dari setiap gudang ke setiap toko dalam Rupiah."
          />

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="sticky left-0 z-10 bg-slate-50 px-4 py-3 text-left text-slate-600">
                    Gudang / Toko
                  </th>
                  {stores.map((s) => (
                    <th
                      key={s.id}
                      className="px-3 py-3 text-center text-slate-600"
                    >
                      {s.name}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {warehouses.map((w, i) => (
                  <tr key={w.id} className="border-t border-slate-100">
                    <td className="sticky left-0 z-10 bg-white px-4 py-3 font-semibold text-slate-700">
                      {w.name}
                    </td>
                    {stores.map((s, j) => (
                      <td key={s.id} className="px-2 py-2">
                        <input
                          type="number"
                          min="0"
                          value={costs[i]?.[j] ?? 0}
                          onChange={(e) => updateCost(i, j, e.target.value)}
                          className="w-28 min-h-11 mx-auto block text-center px-2 rounded-lg border border-slate-200 focus:ring-2 focus:ring-indigo-300 outline-none"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-slate-400 mt-3">
            * Biaya dihitung dalam Rupiah per unit. Setiap perubahan data
            disimpan otomatis.
          </p>
        </Card>

        <div className="flex flex-wrap justify-between gap-3 no-print">
          <button
            onClick={resetData}
            className="flex items-center gap-2 px-4 py-3 min-h-11 border border-rose-200 text-rose-600 rounded-xl text-sm font-semibold"
          >
            <RotateCcw size={16} /> Reset Data
          </button>

          <button
            onClick={() => changeTab("calculation")}
            className="flex items-center gap-2 px-5 py-3 min-h-11 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold text-sm"
          >
            Hitung Distribusi <ArrowRight size={17} />
          </button>
        </div>
      </div>
    );
  }

  // ====================================================
  // 9. DASHBOARD PAGE
  // ====================================================

  function DashboardPage() {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-800">
              Dashboard Overview
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Ringkasan kondisi distribusi dan hasil optimasi.
            </p>
          </div>
          <span className="inline-flex w-fit items-center gap-2 text-xs font-semibold bg-emerald-50 text-emerald-700 px-3 py-2 rounded-full">
            <CheckCircle2 size={15} /> Perhitungan Otomatis
          </span>
        </div>

        {/* KPI */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KPI
            title="Total Kapasitas"
            value={`${fmt(result.totalSupply)} Unit`}
            description={`${warehouses.length} gudang aktif`}
            icon={Warehouse}
            color="bg-blue-50 text-blue-600"
          />
          <KPI
            title="Total Kebutuhan"
            value={`${fmt(result.totalDemand)} Unit`}
            description={`${stores.length} toko aktif`}
            icon={Store}
            color="bg-indigo-50 text-indigo-600"
          />
          <KPI
            title="Sisa Stok"
            value={`${fmt(result.totalRemaining)} Unit`}
            description={`${fmt(usedPercent)}% kapasitas digunakan`}
            icon={Boxes}
            color="bg-emerald-50 text-emerald-600"
          />
          <KPI
            title="Total Biaya Minimum"
            value={currency(result.totalCost)}
            description={`${fmt(result.flow)} unit berhasil dikirim`}
            icon={Wallet}
            color="bg-amber-50 text-amber-600"
          />
        </div>

        {/* BALANCE STATUS */}
        <Card className="p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="font-bold text-slate-800">
                Status Keseimbangan Distribusi
              </p>
              <p className="text-sm text-slate-500 mt-1">
                Kapasitas gudang dibandingkan dengan kebutuhan seluruh toko.
              </p>
            </div>
            <span
              className={`w-fit px-4 py-2 rounded-full text-sm font-bold ${
                result.status === "Seimbang"
                  ? "bg-emerald-100 text-emerald-700"
                  : result.status === "Surplus"
                    ? "bg-blue-100 text-blue-700"
                    : "bg-rose-100 text-rose-700"
              }`}
            >
              {result.status}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-5">
            <div className="p-4 bg-slate-50 rounded-xl">
              <p className="text-xs text-slate-500">Total Kapasitas</p>
              <p className="text-xl font-bold mt-1">
                {fmt(result.totalSupply)}
              </p>
            </div>
            <div className="p-4 bg-slate-50 rounded-xl">
              <p className="text-xs text-slate-500">Total Kebutuhan</p>
              <p className="text-xl font-bold mt-1">
                {fmt(result.totalDemand)}
              </p>
            </div>
            <div className="p-4 bg-slate-50 rounded-xl">
              <p className="text-xs text-slate-500">Belum Terpenuhi</p>
              <p className="text-xl font-bold text-rose-600 mt-1">
                {fmt(result.totalUnmet)}
              </p>
            </div>
          </div>

          {result.totalUnmet > 0 && (
            <div className="mt-4 flex gap-2 p-3 bg-rose-50 text-rose-700 rounded-xl text-sm">
              <AlertTriangle size={18} className="shrink-0" />
              Kapasitas gudang belum cukup untuk memenuhi seluruh kebutuhan
              toko.
            </div>
          )}
        </Card>

        {/* WAREHOUSE PROGRESS */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card className="p-4 sm:p-5">
            <h3 className="font-bold text-slate-800 mb-5 flex items-center gap-2">
              <Warehouse size={19} className="text-indigo-600" />
              Penggunaan Kapasitas Gudang
            </h3>

            <div className="space-y-5">
              {warehouses.map((w, i) => (
                <div key={w.id}>
                  <div className="flex justify-between text-sm mb-2 gap-2">
                    <span className="font-semibold text-slate-700">
                      {w.name}
                    </span>
                    <span className="text-slate-500">
                      {fmt(result.warehouseUsed[i])} / {fmt(w.capacity)}
                    </span>
                  </div>
                  <Progress
                    value={result.warehouseUsed[i]}
                    total={w.capacity}
                    color="bg-indigo-500"
                  />
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <h3 className="font-bold text-slate-800 mb-5 flex items-center gap-2">
              <Store size={19} className="text-emerald-600" />
              Pemenuhan Kebutuhan Toko
            </h3>

            <div className="space-y-5">
              {stores.map((s, i) => (
                <div key={s.id}>
                  <div className="flex justify-between text-sm mb-2 gap-2">
                    <span className="font-semibold text-slate-700">
                      {s.name}
                    </span>
                    <span className="text-slate-500">
                      {fmt(result.storeReceived[i])} / {fmt(s.demand)}
                    </span>
                  </div>
                  <Progress
                    value={result.storeReceived[i]}
                    total={s.demand}
                    color="bg-emerald-500"
                  />
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* ALLOCATION MATRIX */}
        <Card className="p-4 sm:p-6">
          <SectionTitle
            icon={Grid3X3}
            title="Matriks Alokasi Barang (X)"
            description="Jumlah unit barang yang dialokasikan dari gudang menuju toko."
          />

          <div className="overflow-x-auto">
            <table className="w-full min-w-[500px] text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="sticky left-0 bg-slate-50 px-4 py-3 text-left">
                    Gudang
                  </th>
                  {stores.map((s) => (
                    <th key={s.id} className="px-4 py-3 text-center">
                      {s.name}
                    </th>
                  ))}
                  <th className="px-4 py-3 text-center">Total</th>
                </tr>
              </thead>
              <tbody>
                {warehouses.map((w, i) => (
                  <tr key={w.id} className="border-t border-slate-100">
                    <td className="sticky left-0 bg-white px-4 py-3 font-semibold">
                      {w.name}
                    </td>
                    {stores.map((s, j) => (
                      <td key={s.id} className="text-center px-4 py-3">
                        {fmt(result.allocation[i]?.[j] || 0)}
                      </td>
                    ))}
                    <td className="text-center px-4 py-3 font-bold text-indigo-600">
                      {fmt(result.warehouseUsed[i])}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="flex justify-end no-print">
          <button
            onClick={() => changeTab("report")}
            className="flex items-center gap-2 px-5 py-3 min-h-11 bg-indigo-600 text-white rounded-xl font-semibold text-sm"
          >
            Lihat Laporan Lengkap <ArrowRight size={17} />
          </button>
        </div>
      </div>
    );
  }

  // ====================================================
  // 10. CALCULATION PAGE
  // ====================================================

  function CalculationPage() {
    const vectorCapacity = warehouses.map((w) => number(w.capacity));
    const vectorDemand = stores.map((s) => number(s.demand));

    const rowEquations = warehouses.map(
      (w, i) =>
        `${result.allocation[i].map((v, j) => `${fmt(v)}x`).join(" + ")} = ${fmt(result.warehouseUsed[i])} (${w.name})`,
    );

    const colEquations = stores.map((s, j) => {
      const values = warehouses.map((_, i) => fmt(result.allocation[i][j]));
      return `${values.join(" + ")} = ${fmt(result.storeReceived[j])} (${s.name})`;
    });

    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-800">
            Modul Aljabar Linear
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Visualisasi proses matematika dalam optimasi distribusi barang.
          </p>
        </div>

        {/* STEP 1 */}
        <Card className="p-4 sm:p-6">
          <div className="flex items-center gap-3 mb-5">
            <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white grid place-items-center font-bold">
              1
            </span>
            <div>
              <h3 className="font-bold text-slate-800">
                Vektor Kapasitas dan Kebutuhan
              </h3>
              <p className="text-xs text-slate-500">
                Representasi data dalam bentuk vektor kolom.
              </p>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row gap-8">
            <Matrix
              label="Vektor Kapasitas (V kapasitas)"
              values={vectorCapacity.map((v) => [v])}
            />
            <Matrix
              label="Vektor Kebutuhan (V kebutuhan)"
              values={vectorDemand.map((v) => [v])}
            />
          </div>

          <div className="mt-6 p-4 bg-slate-50 rounded-xl text-sm text-slate-600">
            <p>Total kapasitas = {fmt(result.totalSupply)} unit</p>
            <p>Total kebutuhan = {fmt(result.totalDemand)} unit</p>
            <p className="font-bold mt-2">Status: {result.status}</p>
          </div>
        </Card>

        {/* STEP 2 */}
        <Card className="p-4 sm:p-6">
          <div className="flex items-center gap-3 mb-5">
            <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white grid place-items-center font-bold">
              2
            </span>
            <div>
              <h3 className="font-bold text-slate-800">
                Matriks Biaya Distribusi (C)
              </h3>
              <p className="text-xs text-slate-500">
                Matriks M x N dengan M gudang dan N toko.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm border-collapse">
              <tbody>
                {costs.map((row, i) => (
                  <tr key={i}>
                    <td className="px-3 py-3 font-semibold text-slate-600">
                      {warehouses[i].name}
                    </td>
                    {row.map((v, j) => (
                      <td key={j} className="p-2">
                        <div className="bg-indigo-50 text-indigo-700 rounded-lg p-3 text-center font-semibold">
                          {fmt(v)}
                        </div>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {/* STEP 3 */}
        <Card className="p-4 sm:p-6">
          <div className="flex items-center gap-3 mb-5">
            <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white grid place-items-center font-bold">
              3
            </span>
            <div>
              <h3 className="font-bold text-slate-800">
                Sistem Persamaan Linear (SPL)
              </h3>
              <p className="text-xs text-slate-500">
                Kendala kapasitas gudang dan kebutuhan toko.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="p-4 rounded-xl bg-blue-50">
              <p className="font-bold text-blue-800 mb-3">
                Kendala Baris — Gudang
              </p>
              <div className="space-y-3">
                {rowEquations.map((eq, i) => (
                  <div
                    key={i}
                    className="bg-white rounded-lg p-3 text-sm text-slate-700 break-words"
                  >
                    {eq}
                  </div>
                ))}
              </div>
              <p className="text-xs text-blue-700 mt-3">
                Setiap gudang tidak dapat mengirim melebihi kapasitasnya.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-emerald-50">
              <p className="font-bold text-emerald-800 mb-3">
                Kendala Kolom — Toko
              </p>
              <div className="space-y-3">
                {colEquations.map((eq, i) => (
                  <div
                    key={i}
                    className="bg-white rounded-lg p-3 text-sm text-slate-700 break-words"
                  >
                    {eq}
                  </div>
                ))}
              </div>
              <p className="text-xs text-emerald-700 mt-3">
                Setiap toko menerima barang sesuai kebutuhan, selama kapasitas
                tersedia.
              </p>
            </div>
          </div>

          <div className="mt-5 p-4 bg-slate-900 text-slate-100 rounded-xl">
            <p className="font-semibold text-sm mb-2">Fungsi Objektif</p>
            <p className="font-mono text-sm leading-7 break-words">
              Min Z = Σ Σ Cᵢⱼ × Xᵢⱼ
            </p>
            <p className="text-xs text-slate-400 mt-2">
              Dengan Xᵢⱼ ≥ 0, jumlah pengiriman tidak melebihi kapasitas gudang
              dan pemenuhan toko tidak melebihi kebutuhannya.
            </p>
          </div>
        </Card>

        {/* STEP 4 */}
        <Card className="p-4 sm:p-6">
          <div className="flex items-center gap-3 mb-5">
            <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white grid place-items-center font-bold">
              4
            </span>
            <div>
              <h3 className="font-bold text-slate-800">
                Hasil Optimasi — Matriks X
              </h3>
              <p className="text-xs text-slate-500">
                Alokasi optimal dengan algoritma Minimum Cost Flow.
              </p>
            </div>
          </div>

          <Matrix label="Matriks Alokasi X" values={result.allocation} />

          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="p-3 text-left">Rute</th>
                  <th className="p-3 text-right">Unit</th>
                  <th className="p-3 text-right">Biaya / Unit</th>
                  <th className="p-3 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {result.routes.map((r, i) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="p-3">
                      {r.warehouse} → {r.store}
                    </td>
                    <td className="p-3 text-right">{fmt(r.quantity)}</td>
                    <td className="p-3 text-right">{currency(r.unitCost)}</td>
                    <td className="p-3 text-right font-semibold">
                      {currency(r.subtotal)}
                    </td>
                  </tr>
                ))}
                {result.routes.length === 0 && (
                  <tr>
                    <td colSpan="4" className="p-5 text-center text-slate-400">
                      Belum ada barang yang dapat didistribusikan.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {/* STEP 5 */}
        <Card className="p-4 sm:p-6">
          <div className="flex items-center gap-3 mb-5">
            <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white grid place-items-center font-bold">
              5
            </span>
            <div>
              <h3 className="font-bold text-slate-800">
                Perkalian Matriks dan Total Biaya
              </h3>
              <p className="text-xs text-slate-500">Operasi Hadamard C ⊙ X.</p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="p-3 text-left">Rute</th>
                  <th className="p-3 text-right">C (Biaya)</th>
                  <th className="p-3 text-right">X (Unit)</th>
                  <th className="p-3 text-right">C × X</th>
                </tr>
              </thead>
              <tbody>
                {warehouses.map((w, i) =>
                  stores.map((s, j) => (
                    <tr key={`${i}-${j}`} className="border-t border-slate-100">
                      <td className="p-3">
                        {w.name} → {s.name}
                      </td>
                      <td className="p-3 text-right">
                        {currency(costs[i][j])}
                      </td>
                      <td className="p-3 text-right">
                        {fmt(result.allocation[i][j])}
                      </td>
                      <td className="p-3 text-right font-semibold">
                        {currency(costs[i][j] * result.allocation[i][j])}
                      </td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-5 p-5 bg-indigo-600 text-white rounded-xl">
            <p className="text-sm text-indigo-100">
              Total Biaya Distribusi Minimum
            </p>
            <p className="text-2xl sm:text-3xl font-bold mt-2">
              {currency(result.totalCost)}
            </p>
            <p className="text-xs text-indigo-100 mt-2">
              Z = Σ(Cᵢⱼ × Xᵢⱼ) untuk seluruh rute.
            </p>
          </div>
        </Card>

        {/* STEP 6: SQUARE MATRIX */}
        <Card className="p-4 sm:p-6">
          <div className="flex items-center gap-3 mb-5">
            <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white grid place-items-center font-bold">
              6
            </span>
            <div>
              <h3 className="font-bold text-slate-800">
                Mode Demonstrasi Matriks Persegi
              </h3>
              <p className="text-xs text-slate-500">
                Determinan, Gauss-Jordan, dan Aturan Cramer.
              </p>
            </div>
          </div>

          {!squareMode ? (
            <div className="p-4 bg-amber-50 text-amber-800 rounded-xl text-sm flex gap-2">
              <AlertTriangle size={18} className="shrink-0" />
              Mode ini memerlukan jumlah gudang sama dengan jumlah toko. Saat
              ini matriks berukuran {warehouses.length} × {stores.length}.
              Tambahkan atau hapus gudang/toko pada menu Input Data.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="p-4 bg-slate-50 rounded-xl">
                <p className="font-bold text-slate-800 mb-2">
                  Sistem demonstrasi: A × x = b
                </p>
                <p className="text-sm text-slate-600">
                  A adalah matriks biaya C dan b adalah vektor kebutuhan toko.
                  Variabel x merupakan hasil penyelesaian sistem persamaan ini,
                  bukan matriks alokasi pengiriman.
                </p>
              </div>

              <div className="flex flex-col lg:flex-row gap-8">
                <Matrix label="Matriks A" values={costs} />
                <Matrix
                  label="Vektor b"
                  values={vectorDemand.map((v) => [v])}
                />
              </div>

              <div className="p-4 border border-slate-200 rounded-xl">
                <p className="text-sm text-slate-500">Nilai Determinan</p>
                <p className="text-2xl font-bold text-indigo-700 mt-1">
                  det(A) = {fmt(squareResult.det)}
                </p>
                <span
                  className={`inline-block mt-2 text-xs px-3 py-1.5 rounded-full font-bold ${
                    Math.abs(squareResult.det) > 1e-9
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-rose-100 text-rose-700"
                  }`}
                >
                  {Math.abs(squareResult.det) > 1e-9
                    ? "Determinan ≠ 0 : Solusi unik"
                    : "Determinan = 0 : Tidak ada solusi unik"}
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-4 bg-blue-50 rounded-xl">
                  <p className="font-bold text-blue-800 mb-3">
                    Eliminasi Gauss-Jordan
                  </p>
                  {squareResult.gauss.status === "unique" ? (
                    <>
                      <p className="text-sm text-blue-700 mb-2">Solusi x:</p>
                      {squareResult.gauss.solution.map((v, i) => (
                        <p key={i} className="text-sm font-mono text-slate-700">
                          x{i + 1} = {fmt(v)}
                        </p>
                      ))}
                    </>
                  ) : (
                    <p className="text-sm text-rose-600">
                      Matriks singular, solusi unik tidak dapat diperoleh.
                    </p>
                  )}
                </div>

                <div className="p-4 bg-emerald-50 rounded-xl">
                  <p className="font-bold text-emerald-800 mb-3">
                    Aturan Cramer
                  </p>
                  {squareResult.cramer.status === "unique" ? (
                    <>
                      <p className="text-sm text-emerald-700 mb-2">Solusi x:</p>
                      {squareResult.cramer.solution.map((v, i) => (
                        <p key={i} className="text-sm font-mono text-slate-700">
                          x{i + 1} = {fmt(v)}
                        </p>
                      ))}
                    </>
                  ) : (
                    <p className="text-sm text-rose-600">
                      Aturan Cramer tidak dapat digunakan karena det(A) = 0.
                    </p>
                  )}
                </div>
              </div>

              <p className="text-xs text-slate-500 leading-relaxed">
                Catatan: Demonstrasi SPL ini menggunakan matriks biaya dan
                kebutuhan sebagai contoh sistem matematika terpisah. Solusi SPL
                dapat berupa nilai negatif atau pecahan dan tidak otomatis
                menjadi alokasi barang yang layak.
              </p>
            </div>
          )}
        </Card>

        <div className="flex justify-end no-print">
          <button
            onClick={() => changeTab("report")}
            className="flex items-center gap-2 px-5 py-3 min-h-11 bg-indigo-600 text-white rounded-xl font-semibold text-sm"
          >
            Lihat Laporan <ArrowRight size={17} />
          </button>
        </div>
      </div>
    );
  }

  // ====================================================
  // 11. REPORT PAGE
  // ====================================================

  function ReportPage() {
    return (
      <div className="space-y-6 print-area">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-800">
              Laporan Distribusi Barang
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Rincian hasil optimasi alokasi barang dari gudang ke toko.
            </p>
          </div>
          <button
            onClick={() => window.print()}
            className="no-print flex items-center justify-center gap-2 px-4 py-3 min-h-11 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold text-sm"
          >
            <Printer size={18} /> Cetak / Simpan PDF
          </button>
        </div>

        <Card className="p-4 sm:p-6 print-card">
          <div className="flex flex-col sm:flex-row justify-between gap-3 border-b border-slate-100 pb-5">
            <div>
              <div className="flex items-center gap-2">
                <div className="bg-indigo-600 p-2 rounded-lg text-white">
                  <Boxes size={22} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800">
                    Smart Distribution System
                  </h3>
                  <p className="text-xs text-slate-500">
                    Distribution Optimization Report
                  </p>
                </div>
              </div>
            </div>
            <div className="text-sm text-slate-500">
              <p>Tanggal laporan</p>
              <p className="font-semibold text-slate-800">
                {new Date().toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 py-5">
            <div className="p-3 rounded-xl bg-slate-50">
              <p className="text-xs text-slate-500">Kapasitas</p>
              <p className="text-lg font-bold">
                {fmt(result.totalSupply)} Unit
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50">
              <p className="text-xs text-slate-500">Kebutuhan</p>
              <p className="text-lg font-bold">
                {fmt(result.totalDemand)} Unit
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50">
              <p className="text-xs text-slate-500">Terkirim</p>
              <p className="text-lg font-bold">{fmt(result.flow)} Unit</p>
            </div>
            <div className="p-3 rounded-xl bg-indigo-50">
              <p className="text-xs text-indigo-600">Total Biaya</p>
              <p className="text-lg font-bold text-indigo-700">
                {currency(result.totalCost)}
              </p>
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-6 print-card">
          <h3 className="font-bold text-slate-800 mb-4">
            Rincian Alokasi Distribusi
          </h3>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="sticky left-0 bg-slate-50 text-left p-3">
                    No.
                  </th>
                  <th className="p-3 text-left">Gudang → Toko</th>
                  <th className="p-3 text-right">Jumlah Unit</th>
                  <th className="p-3 text-right">Biaya / Unit</th>
                  <th className="p-3 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {result.routes.map((r, i) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="sticky left-0 bg-white p-3">{i + 1}</td>
                    <td className="p-3 font-medium">
                      {r.warehouse} → {r.store}
                    </td>
                    <td className="p-3 text-right">{fmt(r.quantity)}</td>
                    <td className="p-3 text-right">{currency(r.unitCost)}</td>
                    <td className="p-3 text-right font-semibold">
                      {currency(r.subtotal)}
                    </td>
                  </tr>
                ))}
                {result.routes.length === 0 && (
                  <tr>
                    <td colSpan="5" className="p-5 text-center text-slate-400">
                      Tidak ada distribusi yang dapat dilakukan.
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot className="bg-indigo-50 font-bold">
                <tr>
                  <td colSpan="2" className="p-3">
                    TOTAL
                  </td>
                  <td className="p-3 text-right">{fmt(result.flow)}</td>
                  <td className="p-3 text-right">-</td>
                  <td className="p-3 text-right text-indigo-700">
                    {currency(result.totalCost)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>

        <Card className="p-4 sm:p-6 print-card">
          <h3 className="font-bold text-slate-800 mb-5">
            Ringkasan Kinerja Gudang
          </h3>
          <div className="space-y-5">
            {warehouses.map((w, i) => (
              <div key={w.id}>
                <div className="flex justify-between text-sm mb-2 gap-2">
                  <span className="font-semibold">{w.name}</span>
                  <span>
                    {fmt(result.warehouseUsed[i])} / {fmt(w.capacity)} Unit
                  </span>
                </div>
                <Progress value={result.warehouseUsed[i]} total={w.capacity} />
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-4 sm:p-6 print-card">
          <h3 className="font-bold text-slate-800 mb-5">
            Ringkasan Pemenuhan Toko
          </h3>
          <div className="space-y-5">
            {stores.map((s, i) => (
              <div key={s.id}>
                <div className="flex justify-between text-sm mb-2 gap-2">
                  <span className="font-semibold">{s.name}</span>
                  <span>
                    {fmt(result.storeReceived[i])} / {fmt(s.demand)} Unit
                  </span>
                </div>
                <Progress
                  value={result.storeReceived[i]}
                  total={s.demand}
                  color="bg-emerald-500"
                />
              </div>
            ))}
          </div>
        </Card>

        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-600 print-card">
          <p className="font-bold text-slate-800 mb-2">Kesimpulan</p>
          <p>
            Sistem berhasil mengalokasikan {fmt(result.flow)} unit barang dengan
            total biaya distribusi minimum sebesar {currency(result.totalCost)}.
            Status ketersediaan barang adalah {result.status}.
          </p>
          {result.totalUnmet > 0 && (
            <p className="mt-2 text-rose-600 font-semibold">
              Terdapat {fmt(result.totalUnmet)} unit kebutuhan yang belum
              terpenuhi.
            </p>
          )}
        </div>

        <p className="hidden print:block text-center text-xs text-slate-400 pt-5">
          Smart Distribution System — Laporan dibuat secara otomatis.
        </p>
      </div>
    );
  }

  // ====================================================
  // 12. APPLICATION LAYOUT
  // ====================================================

  const pageComponents = {
    dashboard: DashboardPage(),
    input: InputPage(),
    calculation: CalculationPage(),
    report: ReportPage(),
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      {/* TOP NAVBAR */}
      <header className="no-print sticky top-0 z-40 bg-white border-b border-slate-200">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="h-[70px] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 shrink-0 bg-indigo-600 text-white rounded-xl grid place-items-center">
                <Boxes size={23} />
              </div>
              <div className="min-w-0">
                <h1 className="font-extrabold text-slate-800 text-sm sm:text-base truncate">
                  Smart Distribution
                </h1>
                <p className="text-[10px] sm:text-xs text-slate-400 truncate">
                  Distribution Optimization System
                </p>
              </div>
            </div>

            <div className="hidden md:flex items-center gap-2 text-xs text-slate-500">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Client-side Application
            </div>

            <button
              onClick={() => setMobileMenu(!mobileMenu)}
              className="md:hidden p-2 rounded-lg hover:bg-slate-100"
              aria-label="Toggle menu"
            >
              {mobileMenu ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>

          {/* DESKTOP NAVIGATION */}
          <nav className="hidden md:flex items-center gap-2">
            {navigation.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => changeTab(item.id)}
                  className={`flex items-center gap-2 px-4 py-3 border-b-2 text-sm font-semibold transition-colors ${
                    active
                      ? "text-indigo-600 border-indigo-600"
                      : "text-slate-500 border-transparent hover:text-indigo-600"
                  }`}
                >
                  <Icon size={17} />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* MOBILE MENU */}
          {mobileMenu && (
            <div className="md:hidden border-t border-slate-100 py-3 grid grid-cols-2 gap-2">
              {navigation.map((item) => {
                const Icon = item.icon;

                return (
                  <button
                    key={item.id}
                    onClick={() => changeTab(item.id)}
                    className={`flex items-center gap-2 p-3 rounded-xl text-sm font-semibold ${
                      activeTab === item.id
                        ? "bg-indigo-50 text-indigo-700"
                        : "text-slate-600 bg-slate-50"
                    }`}
                  >
                    <Icon size={17} />
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-28 md:pb-10">
        <div className="mb-6 no-print">
          <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">
            Logistics Management /{" "}
            {navigation.find((n) => n.id === activeTab)?.label}
          </p>
        </div>

        {pageComponents[activeTab]}
      </main>

      {/* MOBILE BOTTOM NAVIGATION */}
      <nav className="no-print md:hidden fixed bottom-0 inset-x-0 z-50 bg-white border-t border-slate-200 shadow-[0_-5px_20px_rgba(15,23,42,0.06)]">
        <div className="grid grid-cols-4 max-w-xl mx-auto">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;

            return (
              <button
                key={item.id}
                onClick={() => changeTab(item.id)}
                className={`min-h-[68px] flex flex-col items-center justify-center gap-1 ${
                  active ? "text-indigo-600" : "text-slate-400"
                }`}
              >
                <Icon size={21} strokeWidth={active ? 2.5 : 1.8} />
                <span className="text-[10px] font-semibold">{item.label}</span>
                {active && (
                  <span className="w-5 h-0.5 bg-indigo-600 rounded-full" />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
