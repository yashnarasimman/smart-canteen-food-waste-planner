import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, AlertTriangle, BarChart3, CalendarDays, Check, ChevronDown, ClipboardList,
  CloudUpload, CookingPot, LayoutDashboard, Leaf, LoaderCircle, Package, Plus, RefreshCw,
  Settings, SlidersHorizontal, Trash2, TrendingDown, Utensils, X,
} from "lucide-react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

const API = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8001").replace(/\/$/, "");
const NAV = [
  { id: "dashboard", label: "Overview", icon: LayoutDashboard, group: "Workspace" },
  { id: "inventory", label: "Food inventory", icon: Package, group: "Workspace" },
  { id: "records", label: "Daily records", icon: ClipboardList, group: "Workspace" },
  { id: "forecast", label: "Demand forecast", icon: Activity, group: "Intelligence" },
  { id: "waste", label: "Waste analysis", icon: TrendingDown, group: "Intelligence" },
  { id: "simulator", label: "Policy simulator", icon: SlidersHorizontal, group: "Intelligence" },
  { id: "reports", label: "Reports", icon: BarChart3, group: "Intelligence" },
  { id: "settings", label: "Settings & events", icon: Settings, group: "Manage" },
];
const COLORS = ["#15b8a6", "#35a9da", "#6875e5", "#f3a64a", "#e66d78"];
const today = () => new Date().toISOString().slice(0, 10);

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API}${path}`, options);
  } catch (error) {
    throw new Error(`Cannot reach the API at ${API}. Start FastAPI on port 8001 and check CORS settings.`);
  }
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      message = typeof body.detail === "string" ? body.detail : body.detail?.message || JSON.stringify(body.detail || body);
    } catch { /* use status message */ }
    throw new Error(message);
  }
  if (response.status === 204) return null;
  return response.json();
}

function App() {
  const [page, setPage] = useState("dashboard");
  const [items, setItems] = useState([]);
  const [records, setRecords] = useState([]);
  const [events, setEvents] = useState([]);
  const [summary, setSummary] = useState(null);
  const [daily, setDaily] = useState([]);
  const [waste, setWaste] = useState([]);
  const [settings, setSettings] = useState(null);
  const [forecast, setForecast] = useState(null);
  const [simulation, setSimulation] = useState(null);
  const [overrides, setOverrides] = useState([]);
  const [forecastHistory, setForecastHistory] = useState([]);
  const [simulationHistory, setSimulationHistory] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [apiOnline, setApiOnline] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const [health, itemData, recordData, summaryData, dailyData, wasteData, eventData, settingData, overrideData, forecastData, simulationData] = await Promise.all([
        request("/api/health"), request("/api/items"), request("/api/records"),
        request("/api/analytics/summary"), request("/api/analytics/daily"),
        request("/api/analytics/waste"), request("/api/events"), request("/api/settings"),
        request("/api/overrides"), request("/api/forecasts"), request("/api/simulations"),
      ]);
      setApiOnline(health.status === "ok");
      setItems(itemData); setRecords(recordData); setSummary(summaryData);
      setDaily(dailyData); setWaste(wasteData); setEvents(eventData);
      setSettings(settingData); setOverrides(overrideData);
      setForecastHistory(forecastData); setSimulationHistory(simulationData);
    } catch (e) {
      setApiOnline(false);
      setError(e.message);
    } finally { setBusy(false); }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(""), 3800);
    return () => clearTimeout(timer);
  }, [notice]);

  async function mutate(path, options, success) {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await request(path, options);
      setNotice(success);
      await load();
      return result;
    } catch (e) { setError(e.message); return null; }
    finally { setBusy(false); }
  }

  const current = NAV.find((entry) => entry.id === page) || NAV[0];
  const itemName = useMemo(() => Object.fromEntries(items.map((item) => [item.id, item.name])), [items]);
  const pageProps = { items, records, events, summary, daily, waste, settings, forecast, setForecast, simulation, setSimulation, overrides, forecastHistory, simulationHistory, itemName, busy, apiOnline, mutate, setError, setNotice };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Leaf size={21} /></div>
          <div><strong>sprout<span>.</span></strong><small>CANTEEN INTELLIGENCE</small></div>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        {["Workspace", "Intelligence", "Manage"].map((group) => (
          <div className="nav-group" key={group}>
            {group !== "Workspace" && <div className="workspace-label">{group.toUpperCase()}</div>}
            {NAV.filter((n) => n.group === group).map(({ id, label, icon: Icon }) => (
              <button className={`nav-link ${page === id ? "active" : ""}`} key={id} onClick={() => setPage(id)}>
                <Icon size={17} strokeWidth={1.8} /><span>{label}</span>
                {id === "records" && records.length > 0 && <span className="nav-count">{records.length}</span>}
              </button>
            ))}
          </div>
        ))}
        <div className="sidebar-bottom">
          <div className="sidebar-tip"><div className="tip-icon"><Leaf size={16} /></div><strong>Less waste, more impact.</strong><p>Every recorded meal helps your forecasts get smarter.</p></div>
          <div className="profile"><div className="avatar">CM</div><div><strong>Canteen Manager</strong><small>Workspace admin</small></div><ChevronDown size={15} /></div>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="mobile-brand"><div className="brand-mark"><Leaf size={18} /></div><strong>sprout<span>.</span></strong></div>
          <div className="breadcrumbs">Canteen <span>/</span> <strong>{current.label}</strong></div>
          <div className="top-actions">
            <span className={`connection ${apiOnline ? "online" : "offline"}`}><i />{apiOnline ? "API connected" : "API offline"}</span>
            <button className="icon-button" title="Refresh data" onClick={load} disabled={busy}><RefreshCw size={17} className={busy ? "spin" : ""} /></button>
            <div className="avatar small-avatar">CM</div>
          </div>
        </header>
        <div className="page-content">
          {error && <div className="alert error-alert"><AlertTriangle size={17} /><span>{error}</span><button onClick={() => setError("")}><X size={15} /></button></div>}
          {notice && <div className="alert success-alert"><Check size={17} /><span>{notice}</span><button onClick={() => setNotice("")}><X size={15} /></button></div>}
          {busy && <div className="busy-indicator"><LoaderCircle size={15} className="spin" /> Syncing with your canteen data</div>}
          {page === "dashboard" && <Dashboard {...pageProps} setPage={setPage} />}
          {page === "inventory" && <InventoryPage {...pageProps} />}
          {page === "records" && <RecordsPage {...pageProps} />}
          {page === "forecast" && <ForecastPage {...pageProps} />}
          {page === "waste" && <WastePage {...pageProps} />}
          {page === "simulator" && <SimulatorPage {...pageProps} />}
          {page === "reports" && <ReportsPage {...pageProps} />}
          {page === "settings" && <SettingsPage {...pageProps} />}
          <footer className="footer"><span>Sprout Canteen Intelligence</span><span>Observations stay yours · Forecasts are estimates</span></footer>
        </div>
      </main>
    </div>
  );
}

function PageHeading({ eyebrow, title, description, action }) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}

function StatCard({ label, value, suffix, detail, icon: Icon, tone = "teal" }) {
  return <div className="stat-card"><div className={`stat-icon ${tone}`}><Icon size={19} /></div><div className="stat-label">{label}</div><div className="stat-value">{value}<small>{suffix}</small></div><div className="stat-detail">{detail}</div></div>;
}

function EmptyState({ title, text, action, onClick }) {
  return <div className="empty-state"><div className="empty-icon"><Utensils size={21} /></div><strong>{title}</strong><p>{text}</p>{action && <button className="button secondary small" onClick={onClick}>{action}</button>}</div>;
}

function Dashboard({ summary, daily, waste, items, records, setPage }) {
  const recent = [...records].sort((a, b) => b.record_date.localeCompare(a.record_date)).slice(0, 5);
  return <>
    <PageHeading eyebrow={`${new Date().toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" }).toUpperCase()} · YOUR CANTEEN AT A GLANCE`} title="Good morning, manager" description="A clearer picture of what's being prepared, served, and saved." action={<button className="button primary" onClick={() => setPage("records")}><Plus size={16} /> Add daily record</button>} />
    <div className="stats-grid">
      <StatCard label="Menu items" value={summary?.inventory_items ?? "—"} suffix="" detail="Saved in your inventory" icon={Package} tone="blue" />
      <StatCard label="Food prepared" value={summary?.prepared_total ?? "—"} suffix=" portions" detail={`${summary?.recorded_days || 0} recorded item-days`} icon={CookingPot} />
      <StatCard label="Meals served" value={summary?.sold_total ?? "—"} suffix=" portions" detail={summary?.recorded_days ? "Across recorded days" : "Waiting for your first record"} icon={Utensils} tone="blue" />
      <StatCard label="Leftover food" value={summary?.leftover_total ?? "—"} suffix=" portions" detail={`${summary?.waste_rate ?? 0}% of recorded preparation`} icon={Leaf} tone="amber" />
      <StatCard label="Recorded waste cost" value={summary ? `₹${Number(summary.recorded_waste_cost).toLocaleString("en-IN")}` : "—"} suffix="" detail="Based on item unit costs" icon={TrendingDown} tone="violet" />
    </div>
    <div className="dashboard-grid">
      <section className="panel trend-panel">
        <div className="panel-heading"><div><h2>Production & demand</h2><p>Recorded quantities · last 30 days</p></div><span className="tag"><span className="dot teal-dot" /> Real observations</span></div>
        {daily.length ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={daily} margin={{ top: 10, right: 7, left: -20, bottom: 0 }}><defs><linearGradient id="preparedFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#15b8a6" stopOpacity={0.22} /><stop offset="100%" stopColor="#15b8a6" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#edf1f5" vertical={false} /><XAxis dataKey="date" tickFormatter={(v) => v.slice(5)} tickLine={false} axisLine={false} tick={{ fill: "#8290a1", fontSize: 11 }} /><YAxis tickLine={false} axisLine={false} tick={{ fill: "#8290a1", fontSize: 11 }} /><Tooltip /><Legend iconType="circle" /><Area type="monotone" dataKey="prepared" name="Prepared" stroke="#15b8a6" fill="url(#preparedFill)" strokeWidth={2.5} /><Area type="monotone" dataKey="sold" name="Sold" stroke="#4b9ed0" fill="transparent" strokeWidth={2} /><Area type="monotone" dataKey="leftover" name="Leftover" stroke="#f1ad5d" fill="transparent" strokeWidth={2} /></AreaChart></ResponsiveContainer></div> : <EmptyState title="Your trend starts here" text="Add daily food records to see preparation, sales, and leftovers over time." action="Record food today" onClick={() => setPage("records")} />}
      </section>
      <section className="panel insight-panel">
        <div className="panel-heading"><div><h2>Waste watchlist</h2><p>Items with the most leftover portions</p></div><button className="text-button" onClick={() => setPage("waste")}>View analysis <span>→</span></button></div>
        {waste.length ? <div className="watch-list">{waste.slice(0, 5).map((row, i) => <div className="watch-row" key={row.item}><div className="rank">{String(i + 1).padStart(2, "0")}</div><div className="watch-name"><strong>{row.item}</strong><span>{row.sold} portions sold</span></div><div className="watch-amount"><strong>{row.leftover}</strong><span>leftover</span></div></div>)}</div> : <EmptyState title="No waste data yet" text="Logged leftovers will surface here, without adding sample observations." action={items.length ? "Add a daily record" : "Add inventory first"} onClick={() => setPage(items.length ? "records" : "inventory")} />}
      </section>
    </div>
    <section className="panel recent-panel"><div className="panel-heading"><div><h2>Recent daily records</h2><p>The latest entries saved from your canteen</p></div><button className="text-button" onClick={() => setPage("records")}>All records <span>→</span></button></div>
      {recent.length ? <div className="table-scroll"><table><thead><tr><th>FOOD ITEM</th><th>DATE</th><th>PREPARED</th><th>SOLD</th><th>LEFTOVER</th><th>STATUS</th></tr></thead><tbody>{recent.map((r) => <tr key={r.id}><td><strong>{items.find((x) => x.id === r.item_id)?.name || `Item #${r.item_id}`}</strong></td><td>{r.record_date}</td><td>{r.prepared}</td><td>{r.sold}</td><td>{r.leftover}</td><td><span className={`status ${r.stockout ? "warning" : "good"}`}>{r.stockout ? "Stock-out" : "Recorded"}</span></td></tr>)}</tbody></table></div> : <EmptyState title="No daily entries yet" text="Your dashboard only shows real records saved through your workspace." action="Create first record" onClick={() => setPage("records")} />}
    </section>
  </>;
}

function InventoryPage({ items, mutate, busy }) {
  const blank = { name: "", category: "Main course", unit: "portion", unit_cost: "0", stock_quantity: "0" };
  const [form, setForm] = useState(blank);
  const [editId, setEditId] = useState(null);
  const set = (key, value) => setForm((old) => ({ ...old, [key]: value }));
  async function submit(e) {
    e.preventDefault();
    const body = { ...form, unit_cost: Number(form.unit_cost), stock_quantity: Number(form.stock_quantity) };
    const result = await mutate(editId ? `/api/items/${editId}` : "/api/items", { method: editId ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, editId ? "Inventory item updated." : "Inventory item added.");
    if (result !== null) { setForm(blank); setEditId(null); }
  }
  function edit(item) { setEditId(item.id); setForm({ name: item.name, category: item.category, unit: item.unit, unit_cost: String(item.unit_cost), stock_quantity: String(item.stock_quantity) }); }
  return <>
    <PageHeading eyebrow="STOCK CONTROL" title="Food inventory" description="Keep your item list and unit costs current. Inventory entries are not food-consumption observations." />
    <div className="content-grid inventory-layout">
      <section className="panel form-panel"><div className="panel-heading"><div><h2>{editId ? "Edit inventory item" : "Add an item"}</h2><p>Set the details used in waste-cost calculations.</p></div>{editId && <button className="icon-button" onClick={() => { setEditId(null); setForm(blank); }}><X size={17} /></button>}</div>
        <form onSubmit={submit} className="form-stack">
          <Field label="Food item name"><input required maxLength="120" value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Vegetable biryani" /></Field>
          <div className="two-fields"><Field label="Category"><input value={form.category} onChange={(e) => set("category", e.target.value)} placeholder="Main course" /></Field><Field label="Unit"><input value={form.unit} onChange={(e) => set("unit", e.target.value)} placeholder="portion" /></Field></div>
          <div className="two-fields"><Field label="Cost per unit (₹)"><input type="number" min="0" step="0.01" value={form.unit_cost} onChange={(e) => set("unit_cost", e.target.value)} /></Field><Field label="Stock on hand"><input type="number" min="0" step="1" value={form.stock_quantity} onChange={(e) => set("stock_quantity", e.target.value)} /></Field></div>
          <button className="button primary full" disabled={busy}>{editId ? "Save changes" : <><Plus size={16} /> Add to inventory</>}</button>
        </form>
      </section>
      <section className="panel table-panel"><div className="panel-heading"><div><h2>Inventory items <span className="count-pill">{items.length}</span></h2><p>Current items available for daily logging</p></div></div>
        {items.length ? <div className="table-scroll"><table><thead><tr><th>ITEM</th><th>CATEGORY</th><th>ON HAND</th><th>UNIT COST</th><th>ACTIONS</th></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td><div className="item-cell"><span className="item-badge"><Utensils size={15} /></span><strong>{item.name}</strong></div></td><td>{item.category}</td><td>{item.stock_quantity} {item.unit}</td><td>₹{Number(item.unit_cost).toFixed(2)}</td><td><div className="row-actions"><button className="action-button" onClick={() => edit(item)}>Edit</button><button className="action-button danger" title={`Delete ${item.name}`} onClick={() => window.confirm(`Delete ${item.name} and its daily records?`) && mutate(`/api/items/${item.id}`, { method: "DELETE" }, "Inventory item deleted.")}><Trash2 size={15} /></button></div></td></tr>)}</tbody></table></div> : <EmptyState title="Your inventory is empty" text="Add real menu items to start tracking stock and logging meals." />}
      </section>
    </div>
  </>;
}

function Field({ label, children, hint }) { return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>; }

function RecordsPage({ items, records, mutate, busy }) {
  const blank = { item_id: "", record_date: today(), prepared: "", sold: "", leftover: "", disposed: "0", stockout: false };
  const [form, setForm] = useState(blank);
  const [editId, setEditId] = useState(null);
  const [csvFile, setCsvFile] = useState(null);
  const [tab, setTab] = useState("record");
  const set = (key, value) => setForm((old) => ({ ...old, [key]: value }));
  const derived = Math.max(0, (Number(form.prepared) || 0) - (Number(form.sold) || 0) - (Number(form.disposed) || 0));
  async function submit(e) {
    e.preventDefault();
    const body = { ...form, item_id: Number(form.item_id), prepared: Number(form.prepared), sold: Number(form.sold), disposed: Number(form.disposed), leftover: form.leftover === "" ? null : Number(form.leftover) };
    const result = await mutate(editId ? `/api/records/${editId}` : "/api/records", { method: editId ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, editId ? "Daily record updated." : "Daily record saved.");
    if (result !== null) { setForm({ ...blank, item_id: items[0]?.id || "" }); setEditId(null); }
  }
  function edit(r) { setEditId(r.id); setForm({ item_id: r.item_id, record_date: r.record_date, prepared: r.prepared, sold: r.sold, leftover: r.leftover, disposed: r.disposed, stockout: r.stockout }); window.scrollTo({ top: 0, behavior: "smooth" }); }
  async function upload(e) {
    e.preventDefault();
    if (!csvFile) return;
    const data = new FormData(); data.append("file", csvFile);
    const result = await mutate("/api/records/upload-csv", { method: "POST", body: data }, "CSV records imported.");
    if (result) setCsvFile(null);
  }
  return <>
    <PageHeading eyebrow="OBSERVATIONS" title="Daily food records" description="Log what was prepared and sold. Leftovers are calculated and reconciled before saving." />
    <div className="content-grid record-layout">
      <section className="panel form-panel"><div className="segmented"><button className={tab === "record" ? "selected" : ""} onClick={() => setTab("record")}><Plus size={14} /> Daily entry</button><button className={tab === "csv" ? "selected" : ""} onClick={() => setTab("csv")}><CloudUpload size={14} /> CSV upload</button></div>
        {tab === "record" ? <>
          <div className="panel-heading"><div><h2>{editId ? "Edit food record" : "Record today's food"}</h2><p>These are real observations, not estimates.</p></div></div>
          {!items.length ? <EmptyState title="Add inventory first" text="Daily records are linked to an inventory item." /> : <form onSubmit={submit} className="form-stack">
            <Field label="Food item"><select required value={form.item_id} onChange={(e) => set("item_id", e.target.value)}><option value="">Select an item</option>{items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></Field>
            <Field label="Record date"><input required type="date" value={form.record_date} onChange={(e) => set("record_date", e.target.value)} /></Field>
            <div className="two-fields"><Field label="Prepared (portions)"><input required type="number" min="0" value={form.prepared} onChange={(e) => set("prepared", e.target.value)} /></Field><Field label="Sold (portions)"><input required type="number" min="0" value={form.sold} onChange={(e) => set("sold", e.target.value)} /></Field></div>
            <div className="two-fields"><Field label="Leftover (auto-calculated)" hint="Change only if you know the exact count"><input type="number" min="0" value={form.leftover === "" ? derived : form.leftover} onChange={(e) => set("leftover", e.target.value)} /></Field><Field label="Other disposal"><input type="number" min="0" value={form.disposed} onChange={(e) => set("disposed", e.target.value)} /></Field></div>
            <label className="check-field"><input type="checkbox" checked={form.stockout} onChange={(e) => set("stockout", e.target.checked)} /><span><strong>Item sold out early</strong><small>Sales are censored; true demand may have been higher.</small></span></label>
            <button className="button primary full" disabled={busy}>{editId ? "Save record" : "Save daily record"}</button>
            {editId && <button type="button" className="button secondary full" onClick={() => { setEditId(null); setForm({ ...blank, item_id: items[0]?.id || "" }); }}>Cancel editing</button>}
          </form>}
        </> : <><div className="panel-heading"><div><h2>Import records from CSV</h2><p>Validated atomically; invalid rows prevent all imports.</p></div></div><form onSubmit={upload} className="form-stack"><div className="upload-box"><CloudUpload size={25} /><strong>Choose a CSV file</strong><span>Required: date, item_name, prepared, sold</span><input type="file" accept=".csv,text/csv" onChange={(e) => setCsvFile(e.target.files?.[0] || null)} />{csvFile && <small>{csvFile.name}</small>}</div><p className="form-note">Item names must match your inventory. Optional columns: leftover, disposed, stockout.</p><button className="button primary full" disabled={!csvFile || busy}>Validate & import CSV</button></form></>}
      </section>
      <section className="panel table-panel"><div className="panel-heading"><div><h2>Recorded days <span className="count-pill">{records.length}</span></h2><p>Saved observations, newest first</p></div></div>
        {records.length ? <div className="table-scroll"><table><thead><tr><th>DATE / ITEM</th><th>PREPARED</th><th>SOLD</th><th>LEFTOVER</th><th>STATUS</th><th></th></tr></thead><tbody>{records.map((r) => <tr key={r.id}><td><strong>{items.find((i) => i.id === r.item_id)?.name || `Item #${r.item_id}`}</strong><small className="cell-sub">{r.record_date}</small></td><td>{r.prepared}</td><td>{r.sold}</td><td>{r.leftover}</td><td><span className={`status ${r.stockout ? "warning" : "good"}`}>{r.stockout ? "Stock-out" : "Complete"}</span></td><td><div className="row-actions"><button className="action-button" onClick={() => edit(r)}>Edit</button><button className="action-button danger" onClick={() => window.confirm("Delete this daily record?") && mutate(`/api/records/${r.id}`, { method: "DELETE" }, "Daily record deleted.")}><Trash2 size={15} /></button></div></td></tr>)}</tbody></table></div> : <EmptyState title="No records saved yet" text="Start with a daily entry or import your historical CSV." />}
      </section>
    </div>
  </>;
}

function ForecastPage({ items, forecast, setForecast, mutate, busy }) {
  const [itemId, setItemId] = useState("");
  const [method, setMethod] = useState("auto");
  const [horizon, setHorizon] = useState(7);
  const [managerName, setManagerName] = useState("");
  const [approved, setApproved] = useState("");
  const [reason, setReason] = useState("");
  async function run(e) {
    e.preventDefault();
    const result = await mutate("/api/forecasts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ item_id: Number(itemId), method, horizon: Number(horizon) }) }, "Demand forecast generated from recorded history.");
    if (result) { setForecast(result); setApproved(String(result.recommended_quantity)); }
  }
  async function saveOverride(e) {
    e.preventDefault();
    const result = await mutate("/api/overrides", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ item_id: forecast.item_id, forecast_id: forecast.forecast_id, recommended_quantity: forecast.recommended_quantity, approved_quantity: Number(approved), reason, manager_name: managerName || null }) }, "Manager override saved.");
    if (result) { setReason(""); }
  }
  return <>
    <PageHeading eyebrow="DEMAND INTELLIGENCE" title="Demand forecast" description="Estimate preparation quantities from historical, non-stock-out demand. Forecasts are clearly separated from actual observations." />
    <div className="content-grid forecast-layout">
      <section className="panel form-panel"><div className="panel-heading"><div><h2>Forecast setup</h2><p>Choose an item and forecasting approach.</p></div></div>
        {items.length ? <form onSubmit={run} className="form-stack">
          <Field label="Food item"><select required value={itemId} onChange={(e) => setItemId(e.target.value)}><option value="">Select an item</option>{items.map((i) => <option value={i.id} key={i.id}>{i.name}</option>)}</select></Field>
          <Field label="Forecast method"><select value={method} onChange={(e) => setMethod(e.target.value)}><option value="auto">Auto-select based on history</option><option value="rolling">Rolling average</option><option value="seasonal">Day-of-week seasonal baseline</option><option value="random_forest">Random forest (minimum history required)</option></select></Field>
          <Field label="Forecast horizon (days)"><select value={horizon} onChange={(e) => setHorizon(e.target.value)}>{[3, 7, 14, 30].map((n) => <option key={n}>{n}</option>)}</select></Field>
          <div className="helper-box"><Activity size={17} /><span>Stock-out days are excluded as censored observations. Cancelled events do not add demand uplift.</span></div>
          <button className="button primary full" disabled={busy}><Activity size={16} /> Generate forecast</button>
        </form> : <EmptyState title="Inventory needed" text="Add menu items and daily observations before forecasting." />}
      </section>
      <section className="panel forecast-output">
        {forecast ? <>
          <div className="panel-heading"><div><span className="tag"><span className="dot blue-dot" /> MODEL ESTIMATE</span><h2 className="output-title">{forecast.item_name} demand outlook</h2><p>{forecast.method.replace("_", " ")} · {forecast.training_records} training records · {forecast.censored_records_excluded} stock-out days excluded</p></div><div className="recommended"><small>PREP/DAY GUIDANCE</small><strong>{forecast.recommended_quantity}</strong><span>portions</span></div></div>
          <div className="chart-wrap forecast-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={forecast.days} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}><defs><linearGradient id="forecastArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#20b9a7" stopOpacity={0.2} /><stop offset="100%" stopColor="#20b9a7" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#edf1f5" vertical={false} /><XAxis dataKey="date" tickFormatter={(v) => v.slice(5)} tickLine={false} axisLine={false} tick={{ fill: "#8290a1", fontSize: 11 }} /><YAxis tickLine={false} axisLine={false} tick={{ fill: "#8290a1", fontSize: 11 }} /><Tooltip /><Area type="monotone" dataKey="upper" name="Upper estimate" stroke="#c1d9d8" fill="transparent" strokeDasharray="4 4" /><Area type="monotone" dataKey="lower" name="Lower estimate" stroke="#c1d9d8" fill="transparent" strokeDasharray="4 4" /><Area type="monotone" dataKey="demand" name="Expected demand" stroke="#14aa9b" fill="url(#forecastArea)" strokeWidth={2.5} /></AreaChart></ResponsiveContainer></div>
          <p className="form-note">{forecast.uncertainty_note}</p>
          <div className="forecast-days">{forecast.days.map((d) => <div className="forecast-day" key={d.date}><span>{d.date.slice(5)}</span><strong>{d.demand}</strong><small>{d.lower}–{d.upper} range {d.event ? `· ${d.event}` : ""}</small></div>)}</div>
          <form onSubmit={saveOverride} className="override-box"><div className="override-title"><div><strong>Manager override</strong><small>Save a human-approved preparation quantity and the reason.</small></div><span className="tag">Review required</span></div><div className="override-fields"><Field label="Manager name"><input value={managerName} onChange={(e) => setManagerName(e.target.value)} placeholder="Optional" /></Field><Field label="Approved portions"><input required type="number" min="0" value={approved} onChange={(e) => setApproved(e.target.value)} /></Field></div><Field label="Reason for override"><input required minLength="3" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Expected lower attendance this Friday" /></Field><button className="button secondary" disabled={busy}>Save manager override</button></form>
        </> : <EmptyState title="Forecasts from your history" text="Generate a forecast after recording enough real demand. No sample observations are included." />}
      </section>
    </div>
  </>;
}

function WastePage({ waste, summary, daily }) {
  return <>
    <PageHeading eyebrow="WASTE ANALYSIS" title="Make leftovers visible" description="Understand where food is left over and what those recorded portions cost." />
    <div className="stats-grid compact-stats"><StatCard label="Recorded leftover" value={summary?.leftover_total ?? "—"} suffix=" portions" detail="Across saved daily records" icon={Leaf} tone="amber" /><StatCard label="Waste rate" value={`${summary?.waste_rate ?? 0}%`} suffix="" detail="Leftover ÷ prepared" icon={TrendingDown} /><StatCard label="Estimated waste cost" value={`₹${Number(summary?.recorded_waste_cost || 0).toLocaleString("en-IN")}`} suffix="" detail="Leftover portions × unit cost" icon={Activity} tone="violet" /></div>
    <section className="panel chart-panel"><div className="panel-heading"><div><h2>Leftovers by menu item</h2><p>Recorded leftover portions and their estimated unit cost</p></div><span className="tag"><span className="dot amber-dot" /> Actual records</span></div>
      {waste.length ? <div className="wide-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={waste} margin={{ top: 10, right: 15, left: 0, bottom: 5 }}><CartesianGrid stroke="#edf1f5" vertical={false} /><XAxis dataKey="item" tickLine={false} axisLine={false} tick={{ fill: "#8290a1", fontSize: 11 }} /><YAxis tickLine={false} axisLine={false} tick={{ fill: "#8290a1", fontSize: 11 }} /><Tooltip /><Bar dataKey="leftover" name="Leftover portions" radius={[6, 6, 0, 0]}>{waste.map((entry, index) => <Cell key={entry.item} fill={COLORS[index % COLORS.length]} />)}</Bar></BarChart></ResponsiveContainer></div> : <EmptyState title="No waste to analyze yet" text="Log your prepared, sold, and leftover portions to build this view." />}
    </section>
    <section className="panel recent-panel"><div className="panel-heading"><div><h2>Daily pattern</h2><p>Prepared versus sold quantities from actual records</p></div></div>{daily.length ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={daily}><CartesianGrid stroke="#edf1f5" vertical={false} /><XAxis dataKey="date" tickFormatter={(v) => v.slice(5)} tickLine={false} axisLine={false} tick={{ fill: "#8290a1", fontSize: 11 }} /><YAxis tickLine={false} axisLine={false} tick={{ fill: "#8290a1", fontSize: 11 }} /><Tooltip /><Legend /><Area dataKey="prepared" name="Prepared" stroke="#14aa9b" fill="#e1f6f2" /><Area dataKey="sold" name="Sold" stroke="#4b9ed0" fill="#edf6fb" /></AreaChart></ResponsiveContainer></div> : <EmptyState title="No daily pattern yet" text="Your analysis will appear once daily food records have been added." />}</section>
  </>;
}

function SimulatorPage({ items, simulation, setSimulation, mutate, busy }) {
  const [itemId, setItemId] = useState("");
  const [horizon, setHorizon] = useState(7);
  const [penalty, setPenalty] = useState(2);
  async function run(e) {
    e.preventDefault();
    const result = await mutate("/api/simulations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ item_id: Number(itemId), horizon: Number(horizon), shortage_penalty: Number(penalty) }) }, "Three preparation policies compared against recorded history.");
    if (result) setSimulation(result);
  }
  return <>
    <PageHeading eyebrow="DECISION SUPPORT" title="Three-policy simulator" description="Compare historical back-test costs under three preparation strategies. Adjust the cost of a missed sale to reflect your priorities." />
    <div className="content-grid simulator-layout"><section className="panel form-panel"><div className="panel-heading"><div><h2>Simulation assumptions</h2><p>Every cost shown is an estimate based on saved observations.</p></div></div>
      {items.length ? <form onSubmit={run} className="form-stack"><Field label="Food item"><select required value={itemId} onChange={(e) => setItemId(e.target.value)}><option value="">Select an item</option>{items.map((i) => <option value={i.id} key={i.id}>{i.name} · ₹{Number(i.unit_cost).toFixed(2)}/unit</option>)}</select></Field><Field label="Evaluation horizon (days)"><select value={horizon} onChange={(e) => setHorizon(e.target.value)}>{[3, 7, 14, 30].map((n) => <option key={n}>{n}</option>)}</select></Field><Field label="Shortage penalty per missed portion (₹)"><input type="number" min="0" step="0.5" value={penalty} onChange={(e) => setPenalty(e.target.value)} /></Field><div className="helper-box"><SlidersHorizontal size={17} /><span>Penalty is a configurable assumption. Change it to see lost-sales cost sensitivity.</span></div><button className="button primary full" disabled={busy}>Compare preparation policies</button></form> : <EmptyState title="No menu items" text="Add items and daily records before running a historical comparison." />}
    </section>
    <section className="panel simulator-results"><div className="panel-heading"><div><h2>Policy comparison</h2><p>{simulation ? `${simulation.item_name} · ${simulation.historical_observations} uncensored historical days · ₹${simulation.shortage_penalty} shortage penalty` : "Results will appear here after you run a simulation."}</p></div>{simulation && <span className="tag">Estimated</span>}</div>
      {simulation ? <><div className="policy-grid">{simulation.policies.map((p, i) => <div className={`policy-card ${i === 1 ? "recommended-policy" : ""}`} key={p.policy}><div className="policy-top"><span className="policy-index">0{i + 1}</span>{i === 1 && <span className="recommended-tag">BALANCED</span>}</div><h3>{p.policy}</h3><div className="prep-number">{p.prep_quantity}<small>portions/day</small></div><div className="policy-line"><span>Expected leftover</span><strong>{p.expected_waste_units}</strong></div><div className="policy-line"><span>Expected shortage</span><strong>{p.expected_shortage_units}</strong></div><div className="policy-line"><span>Waste cost</span><strong>₹{p.waste_cost.toFixed(2)}</strong></div><div className="policy-line"><span>Lost-sales cost</span><strong>₹{p.lost_sales_cost.toFixed(2)}</strong></div><div className="policy-total"><span>Estimated total</span><strong>₹{p.total_cost.toFixed(2)}</strong></div></div>)}</div><p className="form-note"><AlertTriangle size={14} /> {simulation.note} The selected horizon is a planning window; this estimate back-tests on available records.</p></> : <EmptyState title="Model the trade-off" text="Run a comparison to see how lean, balanced, and buffer preparation change estimated waste and shortage costs." />}
    </section></div>
  </>;
}

function ReportsPage({ summary, daily, waste, overrides, forecastHistory, simulationHistory }) {
  const exportCsv = () => {
    const rows = [["date", "prepared", "sold", "leftover"], ...daily.map((r) => [r.date, r.prepared, r.sold, r.leftover])];
    const blob = new Blob([rows.map((row) => row.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = "canteen-daily-report.csv"; a.click(); URL.revokeObjectURL(url);
  };
  const pieData = waste.map((item) => ({ name: item.item, value: item.leftover }));
  return <>
    <PageHeading eyebrow="REPORTING" title="Reports & analytics" description="A transparent view of saved canteen data. Download a daily summary for your own records." action={<button className="button secondary" onClick={exportCsv} disabled={!daily.length}><CloudUpload size={16} /> Export daily CSV</button>} />
    <div className="stats-grid compact-stats"><StatCard label="Recorded item-days" value={summary?.recorded_days ?? "—"} suffix="" detail="Only saved actual observations" icon={CalendarDays} /><StatCard label="Total portions sold" value={summary?.sold_total ?? "—"} suffix="" detail="From daily records" icon={Utensils} tone="blue" /><StatCard label="Saved manager overrides" value={overrides.length} suffix="" detail="Human decisions documented" icon={Check} tone="violet" /></div>
    <div className="dashboard-grid report-grid"><section className="panel"><div className="panel-heading"><div><h2>Recorded daily quantities</h2><p>Prepared, sold and leftover</p></div></div>{daily.length ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={daily}><CartesianGrid stroke="#edf1f5" vertical={false} /><XAxis dataKey="date" tickFormatter={(v) => v.slice(5)} tickLine={false} axisLine={false} tick={{ fill: "#8290a1", fontSize: 11 }} /><YAxis tickLine={false} axisLine={false} tick={{ fill: "#8290a1", fontSize: 11 }} /><Tooltip /><Legend /><Bar dataKey="prepared" name="Prepared" fill="#15b8a6" radius={[4, 4, 0, 0]} /><Bar dataKey="sold" name="Sold" fill="#4b9ed0" radius={[4, 4, 0, 0]} /><Bar dataKey="leftover" name="Leftover" fill="#f3a64a" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div> : <EmptyState title="No report data yet" text="Save daily observations to unlock reporting." />}</section>
      <section className="panel"><div className="panel-heading"><div><h2>Leftover mix</h2><p>By item · recorded portions</p></div></div>{pieData.length && pieData.some((d) => d.value > 0) ? <div className="pie-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={pieData} dataKey="value" nameKey="name" innerRadius={65} outerRadius={100} paddingAngle={3}>{pieData.map((entry, i) => <Cell key={entry.name} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip /><Legend /></PieChart></ResponsiveContainer></div> : <EmptyState title="Nothing to chart" text="Leftover portions will be summarized here." />}</section></div>
    <section className="panel recent-panel"><div className="panel-heading"><div><h2>Manager override history</h2><p>Human-approved changes to recommendations</p></div></div>{overrides.length ? <div className="table-scroll"><table><thead><tr><th>ITEM ID</th><th>RECOMMENDED</th><th>APPROVED</th><th>REASON</th><th>CREATED</th></tr></thead><tbody>{overrides.map((o) => <tr key={o.id}><td>{o.item_id}</td><td>{o.recommended_quantity}</td><td><strong>{o.approved_quantity}</strong></td><td>{o.reason}</td><td>{new Date(o.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div> : <EmptyState title="No overrides saved" text="Manager decisions will be recorded here alongside the original recommendation." />}</section>
    <div className="dashboard-grid report-grid"><section className="panel"><div className="panel-heading"><div><h2>Saved forecasts</h2><p>Persisted recommendation history</p></div></div>{forecastHistory.length ? <div className="table-scroll"><table><thead><tr><th>ITEM</th><th>METHOD</th><th>HORIZON</th><th>RECOMMENDED</th><th>CREATED</th></tr></thead><tbody>{forecastHistory.slice(0, 10).map((f) => <tr key={f.forecast_id}><td><strong>{f.item_name}</strong></td><td>{f.method.replace("_", " ")}</td><td>{f.horizon} days</td><td>{f.recommended_quantity}</td><td>{new Date(f.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div> : <EmptyState title="No saved forecasts" text="Forecast results are saved here when generated." />}</section>
      <section className="panel"><div className="panel-heading"><div><h2>Saved simulations</h2><p>Persisted policy comparisons</p></div></div>{simulationHistory.length ? <div className="table-scroll"><table><thead><tr><th>ITEM</th><th>HORIZON</th><th>SHORTAGE PENALTY</th><th>CREATED</th></tr></thead><tbody>{simulationHistory.slice(0, 10).map((s) => <tr key={s.simulation_id}><td><strong>{s.item_name}</strong></td><td>{s.horizon} days</td><td>₹{s.shortage_penalty}</td><td>{new Date(s.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div> : <EmptyState title="No saved simulations" text="Three-policy results will be saved here after a simulation." />}</section></div>
  </>;
}

function SettingsPage({ events, settings, mutate, busy, apiOnline }) {
  const [form, setForm] = useState({ name: "", scheduled_for: today(), demand_multiplier: "1.25", notes: "" });
  async function addEvent(e) {
    e.preventDefault();
    const result = await mutate("/api/events", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, demand_multiplier: Number(form.demand_multiplier), status: "planned" }) }, "Planned event added.");
    if (result) setForm({ name: "", scheduled_for: today(), demand_multiplier: "1.25", notes: "" });
  }
  async function cancelEvent(event) {
    await mutate(`/api/events/${event.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: event.name, scheduled_for: event.scheduled_for, demand_multiplier: event.demand_multiplier, status: "cancelled", notes: event.notes }) }, "Event cancelled; its forecast uplift is no longer applied.");
  }
  return <>
    <PageHeading eyebrow="WORKSPACE CONFIGURATION" title="Settings & events" description="Manage planned events that can affect forecasts. Cancelled events are excluded from demand uplift." />
    <div className="content-grid settings-layout"><section className="panel form-panel"><div className="panel-heading"><div><h2>Add a planned event</h2><p>Use a multiplier only when you have a reasonable attendance estimate.</p></div></div><form onSubmit={addEvent} className="form-stack"><Field label="Event name"><input required maxLength="160" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Inter-college sports day" /></Field><Field label="Scheduled date"><input required type="date" value={form.scheduled_for} onChange={(e) => setForm({ ...form, scheduled_for: e.target.value })} /></Field><Field label="Demand multiplier" hint="1.0 means no change; 1.25 means an estimated 25% uplift"><input type="number" min="0.1" max="5" step="0.05" value={form.demand_multiplier} onChange={(e) => setForm({ ...form, demand_multiplier: e.target.value })} /></Field><Field label="Notes"><input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional context" /></Field><button className="button primary full" disabled={busy}><Plus size={16} /> Add planned event</button></form></section>
      <section className="panel table-panel"><div className="panel-heading"><div><h2>Event calendar <span className="count-pill">{events.length}</span></h2><p>Events currently saved in this workspace</p></div></div>{events.length ? <div className="event-list">{events.map((event) => <div className="event-row" key={event.id}><div className="event-date"><strong>{new Date(`${event.scheduled_for}T00:00:00`).getDate()}</strong><span>{new Date(`${event.scheduled_for}T00:00:00`).toLocaleString("en", { month: "short" })}</span></div><div className="event-info"><strong>{event.name}</strong><span>{event.demand_multiplier}× demand assumption {event.notes ? `· ${event.notes}` : ""}</span></div><span className={`status ${event.status === "planned" ? "good" : "neutral"}`}>{event.status}</span>{event.status === "planned" && <button className="action-button danger" onClick={() => cancelEvent(event)}>Cancel</button>}</div>)}</div> : <EmptyState title="No events planned" text="Add a real upcoming event if you expect it to change demand." />}</section>
    </div>
    <section className="panel settings-meta"><div className="panel-heading"><div><h2>Application status</h2><p>Environment and connection information</p></div><span className={`status ${apiOnline ? "good" : "warning"}`}>{apiOnline ? "Connected" : "Offline"}</span></div><div className="meta-grid"><div><small>ENVIRONMENT</small><strong>{settings?.environment || "—"}</strong></div><div><small>DATABASE</small><strong>{settings?.database || "—"}</strong></div><div><small>ALLOWED BROWSER ORIGINS</small><strong>{settings?.cors_origins?.join(", ") || "—"}</strong></div></div><div className="notice-box"><AlertTriangle size={17} /><p>Authentication is not enabled in this project build. Do not expose this instance publicly with sensitive operational data until access control is implemented.</p></div></section>
  </>;
}

export default App;
