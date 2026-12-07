/* TransitOps — Application logic (Backend API + Offline Demo Mode + Chart.js) */
(function () {
  "use strict";

  const KEYS = {
    vehicles: "transitops_vehicles_demo_v2",
    drivers: "transitops_drivers_demo_v2",
    trips: "transitops_trips_demo_v2",
    expenses: "transitops_expenses_demo_v2",
    maintenance: "transitops_maintenance_demo_v2",
    profile: "transitops_profile",
    session: "transitops_session",
    theme: "transitops_theme",
    currency: "transitops_currency",
    distance: "transitops_distance",
    profileLocks: "transitops_profile_locks_v2",
    notifications: "transitops_notifications",
    apiBase: "transitops_api_url",
  };

  const DEFAULT_API_BASE = "http://localhost:3001/api";
  const RATES = { INR: 1, USD: 1 / 83, EUR: 1 / 90, GBP: 1 / 106 };
  const SYMBOL = { INR: "₹", USD: "$", EUR: "€", GBP: "£" };
  const KM_TO_MI = 0.621371;
  const MAX_NOTIFICATIONS = 50;

  const RBAC = {
    Admin: [
      "dashboard",
      "vehicles",
      "drivers",
      "dispatch",
      "maintenance",
      "expenses",
      "analytics",
      "settings",
    ],
    "Fleet Manager": [
      "dashboard",
      "vehicles",
      "drivers",
      "dispatch",
      "maintenance",
      "expenses",
      "analytics",
      "settings",
    ],
    Driver: ["dashboard", "dispatch", "analytics", "settings"],
    "Safety Officer": [
      "dashboard",
      "vehicles",
      "drivers",
      "maintenance",
      "analytics",
      "settings",
    ],
    "Financial Analyst": ["dashboard", "expenses", "analytics", "settings"],
  };

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  const load = (k, fallback) => {
    try {
      const raw = localStorage.getItem(k);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  };

  const save = (k, val) => localStorage.setItem(k, JSON.stringify(val));

  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );

  function todayLocal() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function nowTime() {
    return new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function getApiBase() {
    return (
      window.TRANSITOPS_API_URL ||
      localStorage.getItem(KEYS.apiBase) ||
      DEFAULT_API_BASE
    ).replace(/\/+$/, "");
  }

  // In-memory working store (backed by API when mode === "api", or localStorage when mode === "demo")
  const apiCache = {
    vehicles: [],
    drivers: [],
    trips: [],
    maintenance: [],
    expenses: [],
  };

  function seedDemoData() {
    if (!localStorage.getItem(KEYS.vehicles)) {
      save(KEYS.vehicles, [
        {
          reg: "MH-12-AB-1201",
          model: "Tata Ace Gold",
          type: "Mini Truck",
          capacity: 750,
          odometer: 68420,
          acquisitionCost: 780000,
          region: "West",
          status: "Available",
        },
        {
          reg: "MH-14-KL-9088",
          model: "Ashok Leyland Dost+",
          type: "Light Truck",
          capacity: 1500,
          odometer: 91340,
          acquisitionCost: 1120000,
          region: "West",
          status: "On Trip",
        },
        {
          reg: "DL-01-CX-4412",
          model: "Tata 407 Gold SFC",
          type: "Truck",
          capacity: 2950,
          odometer: 120540,
          acquisitionCost: 1680000,
          region: "North",
          status: "In Shop",
        },
        {
          reg: "KA-05-MN-7710",
          model: "Mahindra Bolero Pik-Up",
          type: "Pickup",
          capacity: 1700,
          odometer: 77200,
          acquisitionCost: 980000,
          region: "South",
          status: "Available",
        },
        {
          reg: "TN-09-QP-3055",
          model: "Eicher Pro 2049",
          type: "Truck",
          capacity: 4995,
          odometer: 105880,
          acquisitionCost: 1950000,
          region: "South",
          status: "On Trip",
        },
        {
          reg: "GJ-01-TR-6621",
          model: "BharatBenz 1917R",
          type: "Heavy Truck",
          capacity: 10000,
          odometer: 142300,
          acquisitionCost: 2850000,
          region: "West",
          status: "Available",
        },
        {
          reg: "UP-32-VN-5005",
          model: "Demo Van-05",
          type: "Van",
          capacity: 500,
          odometer: 31120,
          acquisitionCost: 620000,
          region: "North",
          status: "Available",
        },
        {
          reg: "WB-20-RT-8820",
          model: "Tata Prima 5530.S",
          type: "Prime Mover",
          capacity: 35000,
          odometer: 260400,
          acquisitionCost: 5400000,
          region: "East",
          status: "Retired",
        },
      ]);
    }

    if (!localStorage.getItem(KEYS.drivers)) {
      save(KEYS.drivers, [
        {
          name: "Alex Kumar",
          license: "DL-AK-2201",
          category: "LMV",
          expiry: "2027-08-20",
          contact: "9876501001",
          score: 94,
          status: "Available",
        },
        {
          name: "Priya Sharma",
          license: "DL-PS-4407",
          category: "Transport",
          expiry: "2027-11-18",
          contact: "9876501002",
          score: 97,
          status: "On Trip",
        },
        {
          name: "Rohan Mehta",
          license: "DL-RM-3310",
          category: "HMV",
          expiry: "2028-03-04",
          contact: "9876501003",
          score: 91,
          status: "Available",
        },
        {
          name: "Kavya Nair",
          license: "DL-KN-7782",
          category: "Transport",
          expiry: "2026-12-19",
          contact: "9876501004",
          score: 95,
          status: "Available",
        },
        {
          name: "Arjun Singh",
          license: "DL-AS-9912",
          category: "HMV",
          expiry: "2025-01-12",
          contact: "9876501005",
          score: 62,
          status: "Suspended",
        },
        {
          name: "Meera Iyer",
          license: "DL-MI-6105",
          category: "Transport",
          expiry: "2027-06-30",
          contact: "9876501006",
          score: 96,
          status: "On Trip",
        },
        {
          name: "Vikram Das",
          license: "DL-VD-5518",
          category: "LMV",
          expiry: "2027-01-15",
          contact: "9876501007",
          score: 86,
          status: "Off Duty",
        },
      ]);
    }

    if (!localStorage.getItem(KEYS.trips)) {
      save(KEYS.trips, [
        {
          id: "TRP-2101",
          route: "Pune → Mumbai",
          vehicle: "MH-12-AB-1201",
          driver: "Alex Kumar",
          distance: 150,
          cargoWeight: 600,
          revenue: 18500,
          fuelConsumed: 32,
          date: "2026-01-22",
          status: "Completed",
        },
        {
          id: "TRP-2154",
          route: "Delhi → Jaipur",
          vehicle: "DL-01-CX-4412",
          driver: "Rohan Mehta",
          distance: 281,
          cargoWeight: 2500,
          revenue: 32600,
          fuelConsumed: 108,
          date: "2026-02-17",
          status: "Completed",
        },
        {
          id: "TRP-2210",
          route: "Bengaluru → Mysuru",
          vehicle: "KA-05-MN-7710",
          driver: "Kavya Nair",
          distance: 145,
          cargoWeight: 1200,
          revenue: 19800,
          fuelConsumed: 65,
          date: "2026-03-09",
          status: "Completed",
        },
        {
          id: "TRP-2259",
          route: "Ahmedabad → Surat",
          vehicle: "GJ-01-TR-6621",
          driver: "Rohan Mehta",
          distance: 265,
          cargoWeight: 8200,
          revenue: 55400,
          fuelConsumed: 120,
          date: "2026-04-14",
          status: "Completed",
        },
        {
          id: "TRP-2311",
          route: "Lucknow → Kanpur",
          vehicle: "UP-32-VN-5005",
          driver: "Alex Kumar",
          distance: 93,
          cargoWeight: 450,
          revenue: 12800,
          fuelConsumed: 18,
          date: "2026-05-21",
          status: "Completed",
        },
        {
          id: "TRP-2360",
          route: "Chennai → Coimbatore",
          vehicle: "TN-09-QP-3055",
          driver: "Meera Iyer",
          distance: 505,
          cargoWeight: 4200,
          revenue: 68400,
          fuelConsumed: 240,
          date: "2026-06-16",
          status: "Completed",
        },
        {
          id: "TRP-2398",
          route: "Mumbai → Pune",
          vehicle: "MH-12-AB-1201",
          driver: "Priya Sharma",
          distance: 150,
          cargoWeight: 700,
          revenue: 21400,
          fuelConsumed: 36,
          date: "2026-07-05",
          status: "Completed",
        },
        {
          id: "TRP-2401",
          route: "Ahmedabad → Vadodara",
          vehicle: "GJ-01-TR-6621",
          driver: "Rohan Mehta",
          distance: 111,
          cargoWeight: 7400,
          revenue: 29200,
          fuelConsumed: 65,
          date: "2026-07-08",
          status: "Completed",
        },
        {
          id: "TRP-2407",
          route: "Mumbai → Nashik",
          vehicle: "MH-14-KL-9088",
          driver: "Priya Sharma",
          distance: 167,
          cargoWeight: 1300,
          revenue: 26500,
          fuelConsumed: 0,
          date: "2026-07-11",
          status: "Dispatched",
        },
        {
          id: "TRP-2408",
          route: "Chennai → Madurai",
          vehicle: "TN-09-QP-3055",
          driver: "Meera Iyer",
          distance: 462,
          cargoWeight: 4500,
          revenue: 61200,
          fuelConsumed: 0,
          date: "2026-07-12",
          status: "Dispatched",
        },
      ]);
    }

    if (!localStorage.getItem(KEYS.expenses)) {
      save(KEYS.expenses, [
        {
          vehicle: "MH-12-AB-1201",
          type: "Fuel",
          amount: 6200,
          litres: 68,
          date: "2026-01-20",
        },
        {
          vehicle: "DL-01-CX-4412",
          type: "Fuel",
          amount: 9800,
          litres: 108,
          date: "2026-02-15",
        },
        {
          vehicle: "KA-05-MN-7710",
          type: "Fuel",
          amount: 5900,
          litres: 65,
          date: "2026-03-08",
        },
        {
          vehicle: "GJ-01-TR-6621",
          type: "Fuel",
          amount: 16800,
          litres: 185,
          date: "2026-04-13",
        },
        {
          vehicle: "GJ-01-TR-6621",
          type: "Toll",
          amount: 3100,
          litres: 0,
          date: "2026-04-14",
        },
        {
          vehicle: "MH-12-AB-1201",
          type: "Maintenance",
          amount: 5400,
          litres: 0,
          date: "2026-05-02",
        },
        {
          vehicle: "TN-09-QP-3055",
          type: "Maintenance",
          amount: 12400,
          litres: 0,
          date: "2026-06-02",
        },
        {
          vehicle: "TN-09-QP-3055",
          type: "Fuel",
          amount: 21800,
          litres: 240,
          date: "2026-06-15",
        },
        {
          vehicle: "MH-12-AB-1201",
          type: "Toll",
          amount: 1800,
          litres: 0,
          date: "2026-07-05",
        },
        {
          vehicle: "DL-01-CX-4412",
          type: "Maintenance",
          amount: 18500,
          litres: 0,
          date: "2026-07-10",
        },
        {
          vehicle: "MH-14-KL-9088",
          type: "Fuel",
          amount: 7200,
          litres: 79,
          date: "2026-07-11",
        },
      ]);
    }

    if (!localStorage.getItem(KEYS.maintenance)) {
      save(KEYS.maintenance, [
        {
          id: "MNT-1",
          vehicle: "DL-01-CX-4412",
          description: "Brake inspection & pad replacement",
          cost: 18500,
          status: "Open",
          date: "2026-07-10",
        },
        {
          id: "MNT-2",
          vehicle: "MH-12-AB-1201",
          description: "Oil and filter change",
          cost: 5400,
          status: "Closed",
          date: "2026-05-02",
        },
        {
          id: "MNT-3",
          vehicle: "TN-09-QP-3055",
          description: "Tyre rotation and alignment",
          cost: 12400,
          status: "Closed",
          date: "2026-06-02",
        },
      ]);
    } else {
      // Migrate legacy "Active" status to "Open" and ensure IDs exist
      const mList = load(KEYS.maintenance, []);
      let changed = false;
      mList.forEach((m, idx) => {
        if (m.status === "Active") {
          m.status = "Open";
          changed = true;
        }
        if (!m.id) {
          m.id = `MNT-${idx + 1}`;
          changed = true;
        }
      });
      if (changed) save(KEYS.maintenance, mList);
    }

    if (!localStorage.getItem(KEYS.profileLocks)) {
      save(KEYS.profileLocks, {});
    }
  }

  const isApiMode = () => state.session?.mode === "api" && !!state.session?.token;

  const state = {
    get vehicles() {
      return isApiMode() ? apiCache.vehicles : load(KEYS.vehicles, []);
    },
    set vehicles(v) {
      if (isApiMode()) apiCache.vehicles = v;
      else save(KEYS.vehicles, v);
    },
    get drivers() {
      return isApiMode() ? apiCache.drivers : load(KEYS.drivers, []);
    },
    set drivers(v) {
      if (isApiMode()) apiCache.drivers = v;
      else save(KEYS.drivers, v);
    },
    get trips() {
      return isApiMode() ? apiCache.trips : load(KEYS.trips, []);
    },
    set trips(v) {
      if (isApiMode()) apiCache.trips = v;
      else save(KEYS.trips, v);
    },
    get expenses() {
      return isApiMode() ? apiCache.expenses : load(KEYS.expenses, []);
    },
    set expenses(v) {
      if (isApiMode()) apiCache.expenses = v;
      else save(KEYS.expenses, v);
    },
    get maintenance() {
      return isApiMode() ? apiCache.maintenance : load(KEYS.maintenance, []);
    },
    set maintenance(v) {
      if (isApiMode()) apiCache.maintenance = v;
      else save(KEYS.maintenance, v);
    },
    get profile() {
      if (state.session) {
        return {
          name: state.session.name || "A. Morgan",
          email: state.session.email || "a.morgan@transitops.com",
        };
      }
      return load(KEYS.profile, {
        name: "A. Morgan",
        email: "a.morgan@transitops.com",
      });
    },
    set profile(v) {
      save(KEYS.profile, v);
      if (state.session) {
        state.session = { ...state.session, name: v.name, email: v.email };
      }
    },
    get session() {
      return load(KEYS.session, null);
    },
    set session(v) {
      if (v) save(KEYS.session, v);
      else localStorage.removeItem(KEYS.session);
    },
    get notifications() {
      return load(KEYS.notifications, [
        { text: "TransitOps ready.", time: nowTime() },
      ]);
    },
    set notifications(v) {
      save(KEYS.notifications, v.slice(0, MAX_NOTIFICATIONS));
    },
  };

  async function apiFetch(path, options = {}) {
    const headers = {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    };
    if (state.session?.token) {
      headers.Authorization = `Bearer ${state.session.token}`;
    }

    const res = await fetch(`${getApiBase()}${path}`, {
      ...options,
      headers,
    });

    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && path !== "/auth/login") {
      state.session = null;
      showLogin("Session expired. Please sign in again.");
      throw new Error("Unauthorized");
    }
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  function normalizeApiData(vehicles, drivers, trips, maintenance, expenses) {
    apiCache.vehicles = vehicles.map((v) => ({
      id: v.id,
      reg: v.registrationNumber,
      model: v.model,
      type: v.type,
      capacity: Number(v.capacity || 0),
      odometer: Number(v.odometer || 0),
      acquisitionCost: Number(v.acquisitionCost || 0),
      region: v.region || "Unassigned",
      status: v.status,
    }));

    apiCache.drivers = drivers.map((d) => ({
      id: d.id,
      name: d.name,
      license: d.licenseNumber,
      category: d.licenseCategory,
      expiry: String(d.licenseExpiry || "").slice(0, 10),
      contact: d.phone || "",
      score: Number(d.safetyScore ?? 100),
      status: d.status,
    }));

    apiCache.trips = trips.map((t) => ({
      id: t.id,
      vehicleId: t.vehicleId,
      driverId: t.driverId,
      source: t.source,
      destination: t.destination,
      route: `${t.source} → ${t.destination}`,
      vehicle: t.vehicle?.registrationNumber || "",
      driver: t.driver?.name || "",
      distance: Number(t.distance || 0),
      cargoWeight: Number(t.cargoWeight || 0),
      revenue: Number(t.revenue || 0),
      fuelConsumed: Number(t.fuelConsumed || 0),
      date: String(t.createdAt || "").slice(0, 10),
      status: t.status,
    }));

    apiCache.maintenance = maintenance.map((m) => ({
      id: m.id,
      vehicleId: m.vehicleId,
      vehicle: m.vehicle?.registrationNumber || "",
      description: m.description,
      cost: Number(m.cost || 0),
      status: m.status,
      date: String(m.date || m.createdAt || "").slice(0, 10),
    }));

    apiCache.expenses = expenses.map((e) => ({
      id: e.id,
      vehicleId: e.vehicleId,
      vehicle: e.vehicle?.registrationNumber || "",
      type: e.category,
      amount: Number(e.amount || 0),
      litres: Number(e.litres || 0),
      date: String(e.date || e.createdAt || "").slice(0, 10),
    }));
  }

  async function refreshFromApi() {
    if (!isApiMode()) return;
    const [vehicles, drivers, trips, maintenance, expenses] = await Promise.all([
      apiFetch("/vehicles"),
      apiFetch("/drivers"),
      apiFetch("/trips"),
      apiFetch("/maintenance"),
      apiFetch("/expenses"),
    ]);
    normalizeApiData(vehicles, drivers, trips, maintenance, expenses);
  }

  function formatMoney(inr) {
    const c = load(KEYS.currency, "INR");
    const rate = RATES[c] ?? 1;
    const sym = SYMBOL[c] ?? "₹";
    const v = Number(inr || 0) * rate;
    return (
      sym +
      v.toLocaleString(c === "INR" ? "en-IN" : "en-US", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      })
    );
  }

  function formatDistance(km) {
    const unit = load(KEYS.distance, "km");
    const v = unit === "mi" ? Number(km || 0) * KM_TO_MI : Number(km || 0);
    return `${v.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${unit}`;
  }

  function driverEligible(d) {
    return !!d && d.status === "Available" && d.expiry >= todayLocal();
  }

  function statusBadge(s) {
    const m = {
      Available: "bg-sky-500/10 text-sky-600",
      "On Trip": "bg-green-500/10 text-green-600",
      "In Shop": "bg-amber-500/10 text-amber-600",
      Retired: "bg-slate-500/10 text-slate-500",
      Suspended: "bg-rose-500/10 text-rose-600",
      "Off Duty": "bg-slate-500/10 text-slate-500",
      Draft: "bg-slate-500/10 text-slate-500",
      Dispatched: "bg-indigo-500/10 text-indigo-600",
      Completed: "bg-green-500/10 text-green-600",
      Cancelled: "bg-rose-500/10 text-rose-600",
      Open: "bg-amber-500/10 text-amber-600",
      Closed: "bg-slate-500/10 text-slate-500",
    };
    return `<span class="inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${m[s] || m["Off Duty"]}">${esc(s)}</span>`;
  }

  const refreshIcons = () => window.lucide && window.lucide.createIcons();

  function roleIs(...roles) {
    return roles.includes(state.session?.role);
  }

  function permitted() {
    return RBAC[state.session?.role] || [];
  }

  function applyRBAC() {
    const allowed = permitted();
    $$(".nav-link").forEach((b) =>
      b.classList.toggle("hidden", !allowed.includes(b.dataset.view)),
    );

    const canManageAssets = roleIs("Admin", "Fleet Manager");
    const canDispatch = roleIs("Admin", "Fleet Manager");
    const canExport = roleIs("Admin", "Fleet Manager", "Financial Analyst");

    $("#addVehicleBtn")?.classList.toggle("hidden", !canManageAssets);
    $("#addDriverBtn")?.classList.toggle("hidden", !canManageAssets);
    $("#exportCsvBtn")?.classList.toggle("hidden", !canExport);
    $("#dispatchCreatePanel")?.classList.toggle("hidden", !canDispatch);

    const activePanel = $("#activeDispatchesPanel");
    if (activePanel) {
      activePanel.classList.toggle("lg:col-span-3", !canDispatch);
    }

    const active = $(".view.active")?.id.replace("view-", "");
    if (!allowed.includes(active)) {
      navigate(allowed[0] || "settings");
    }
  }

  function navigate(view) {
    const allowed = permitted();
    if (!allowed.includes(view)) view = allowed[0] || "settings";
    $$(".nav-link").forEach((b) =>
      b.classList.toggle("active", b.dataset.view === view),
    );
    $$(".view").forEach((v) =>
      v.classList.toggle("active", v.id === `view-${view}`),
    );
    $("#sidebar")?.classList.remove("open");
    $("#sidebarOverlay")?.classList.add("hidden");
    if (view === "analytics") renderAnalytics();
    refreshIcons();
  }

  function initNav() {
    $$(".nav-link").forEach((b) =>
      b.addEventListener("click", () => navigate(b.dataset.view)),
    );
    $("#menuBtn")?.addEventListener("click", () => {
      $("#sidebar").classList.add("open");
      $("#sidebarOverlay").classList.remove("hidden");
    });
    $("#sidebarOverlay")?.addEventListener("click", () => {
      $("#sidebar").classList.remove("open");
      $("#sidebarOverlay").classList.add("hidden");
    });
  }

  function setTheme(t) {
    save(KEYS.theme, t);
    document.documentElement.classList.toggle("dark", t === "dark");
    if ($("#view-analytics")?.classList.contains("active")) {
      renderAnalytics();
    }
  }

  function initTheme() {
    setTheme(load(KEYS.theme, "light"));
    $("#themeToggle")?.addEventListener("click", () =>
      setTheme(
        document.documentElement.classList.contains("dark") ? "light" : "dark",
      ),
    );
    $$("[data-theme-choice]").forEach((b) =>
      b.addEventListener("click", () => setTheme(b.dataset.themeChoice)),
    );
  }

  function kpi(label, value) {
    return `<div class="kpi-card"><strong>${esc(value)}</strong><span>${esc(label)}</span></div>`;
  }

  function activeTrips() {
    return state.trips.filter((t) => t.status === "Dispatched");
  }

  function syncTripStatuses() {
    if (isApiMode()) return;
    const trips = activeTrips();
    const vehicles = state.vehicles;
    const drivers = state.drivers;
    const maint = state.maintenance;

    vehicles.forEach((v) => {
      const onActiveTrip = trips.some((t) => t.vehicle === v.reg);
      if (onActiveTrip) {
        v.status = "On Trip";
      } else if (v.status === "On Trip") {
        const hasOpenMaint = maint.some(
          (m) => m.vehicle === v.reg && m.status === "Open",
        );
        v.status = hasOpenMaint ? "In Shop" : "Available";
      }
    });

    drivers.forEach((d) => {
      const onActiveTrip = trips.some((t) => t.driver === d.name);
      if (onActiveTrip) {
        d.status = "On Trip";
      } else if (d.status === "On Trip") {
        d.status = "Available";
      }
    });

    state.vehicles = vehicles;
    state.drivers = drivers;
  }

  function renderKPIs() {
    const v = state.vehicles;
    const d = state.drivers;
    const activeVehicles = v.filter((x) => x.status === "On Trip").length;
    const total = state.expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const utilization = v.length
      ? Math.round((activeVehicles / v.length) * 100)
      : 0;

    $("#dashboardKpis").innerHTML = [
      kpi("Active Vehicles", activeVehicles),
      kpi(
        "Available Vehicles",
        v.filter((x) => x.status === "Available").length,
      ),
      kpi("In Shop", v.filter((x) => x.status === "In Shop").length),
      kpi("Drivers On Duty", d.filter((x) => x.status === "On Trip").length),
      kpi("Fleet Utilization", `${utilization}%`),
      kpi("Total Op. Cost", formatMoney(total)),
    ].join("");
  }

  function renderDashboardTrips() {
    const current = $("#currentTripsBody");
    const recent = $("#recentTripsBody");
    const active = activeTrips();

    if (current) {
      current.innerHTML = active.length
        ? active
            .map(
              (t) =>
                `<tr><td class="font-semibold text-indigo-600">${esc(t.id)}</td><td>${esc(t.route)}</td><td>${esc(t.vehicle)}</td><td>${esc(t.driver)}</td><td>${statusBadge(t.status)}</td></tr>`,
            )
            .join("")
        : `<tr><td colspan="5" class="text-center text-slate-400">No current trips</td></tr>`;
    }

    const done = state.trips
      .filter((t) => t.status === "Completed")
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .slice(0, 8);

    if (recent) {
      recent.innerHTML = done.length
        ? done
            .map(
              (t) =>
                `<tr><td class="font-semibold text-indigo-600">${esc(t.id)}</td><td>${esc(t.route)}</td><td>${formatDistance(t.distance)}</td><td>${formatMoney(t.revenue)}</td><td>${esc(t.date)}</td></tr>`,
            )
            .join("")
        : `<tr><td colspan="5" class="text-center text-slate-400">No completed trips</td></tr>`;
    }
  }

  function tripForVehicle(reg) {
    return activeTrips().find((t) => t.vehicle === reg);
  }

  function tripForDriver(name) {
    return activeTrips().find((t) => t.driver === name);
  }

  function renderVehicles() {
    const v = state.vehicles;
    const kpiEl = $("#vehicleKpis");
    if (kpiEl) {
      kpiEl.innerHTML = [
        kpi("Vehicles Registered", v.length),
        kpi(
          "Currently On Trip",
          v.filter((x) => x.status === "On Trip").length,
        ),
        kpi("Available", v.filter((x) => x.status === "Available").length),
        kpi("In Shop", v.filter((x) => x.status === "In Shop").length),
      ].join("");
    }

    const grid = $("#currentVehiclesGrid");
    const active = activeTrips();
    if (grid) {
      grid.innerHTML = active.length
        ? active
            .map(
              (t) =>
                `<div class="trip-card"><strong>${esc(t.vehicle)}</strong><p>${esc(t.id)}</p><p>${esc(t.route)}</p><p>Driver: ${esc(t.driver)}</p></div>`,
            )
            .join("")
        : `<p class="text-sm text-slate-400">No vehicles currently on trip.</p>`;
    }

    const body = $("#vehiclesTableBody");
    const canManage = roleIs("Admin", "Fleet Manager");
    if (body) {
      body.innerHTML = v
        .map((x) => {
          const t = tripForVehicle(x.reg);
          return `<tr><td class="font-semibold">${esc(x.reg)}</td><td>${esc(x.model)}</td><td>${esc(x.type)}</td><td>${Number(x.capacity).toLocaleString()} kg</td><td>${formatDistance(x.odometer)}</td><td>${esc(x.region)}</td><td>${statusBadge(x.status)}</td><td>${t ? `${esc(t.id)}<br><span class="text-xs text-slate-500">${esc(t.driver)}</span>` : "—"}</td><td>${canManage ? `<button data-del-vehicle="${esc(x.id || x.reg)}" class="text-rose-500 hover:text-rose-700" title="Delete vehicle"><i data-lucide="trash-2" class="h-4 w-4"></i></button>` : "—"}</td></tr>`;
        })
        .join("");

      body.querySelectorAll("[data-del-vehicle]").forEach((btn) =>
        btn.addEventListener("click", async () => {
          const key = btn.dataset.delVehicle;
          const vehicle = state.vehicles.find(
            (item) => (item.id || item.reg) === key,
          );
          if (!vehicle) return;
          if (tripForVehicle(vehicle.reg)) {
            alert("Vehicles on active trips cannot be deleted.");
            return;
          }
          if (
            state.maintenance.some(
              (m) => m.vehicle === vehicle.reg && m.status === "Open",
            )
          ) {
            alert("Close open maintenance logs before deleting this vehicle.");
            return;
          }
          if (
            state.trips.some((t) => t.vehicle === vehicle.reg) ||
            state.expenses.some((e) => e.vehicle === vehicle.reg) ||
            state.maintenance.some((m) => m.vehicle === vehicle.reg)
          ) {
            alert(
              "Vehicle has historical records and cannot be deleted. Mark it Retired instead.",
            );
            return;
          }

          try {
            if (isApiMode()) {
              await apiFetch(`/vehicles/${encodeURIComponent(vehicle.id)}`, {
                method: "DELETE",
              });
              await refreshFromApi();
            } else {
              state.vehicles = state.vehicles.filter(
                (item) => item.reg !== vehicle.reg,
              );
            }
            addNotification(`Vehicle ${vehicle.reg} removed.`);
            renderAll();
          } catch (err) {
            alert(err.message || "Failed to delete vehicle.");
          }
        }),
      );
    }
    refreshIcons();
  }

  function renderDrivers() {
    const d = state.drivers;
    const kpiEl = $("#driverKpis");
    if (kpiEl) {
      kpiEl.innerHTML = [
        kpi("Drivers Registered", d.length),
        kpi(
          "Currently Driving",
          d.filter((x) => x.status === "On Trip").length,
        ),
        kpi("Available", d.filter((x) => x.status === "Available").length),
        kpi("Suspended", d.filter((x) => x.status === "Suspended").length),
      ].join("");
    }

    const grid = $("#currentDriversGrid");
    const active = activeTrips();
    if (grid) {
      grid.innerHTML = active.length
        ? active
            .map(
              (t) =>
                `<div class="trip-card"><strong>${esc(t.driver)}</strong><p>${esc(t.id)}</p><p>${esc(t.route)}</p><p>Vehicle: ${esc(t.vehicle)}</p></div>`,
            )
            .join("")
        : `<p class="text-sm text-slate-400">No drivers currently on trip.</p>`;
    }

    const body = $("#driversTableBody");
    const canManage = roleIs("Admin", "Fleet Manager");
    const today = todayLocal();
    if (body) {
      body.innerHTML = d
        .map((x) => {
          const t = tripForDriver(x.name);
          const expired = x.expiry < today;
          const driverKey = x.id || x.license;
          const actionHtml = !canManage
            ? "—"
            : x.status === "On Trip"
              ? '<span class="text-xs text-slate-400">On Trip</span>'
              : `<div class="flex items-center gap-2"><button data-toggle-driver="${esc(driverKey)}" class="btn-secondary py-1 px-2 text-xs">${x.status === "Suspended" ? "Reinstate" : "Suspend"}</button><button data-del-driver="${esc(driverKey)}" class="text-rose-500 hover:text-rose-700" title="Delete driver"><i data-lucide="trash-2" class="h-4 w-4"></i></button></div>`;

          return `<tr><td class="font-semibold">${esc(x.name)}</td><td>${esc(x.license)}</td><td>${esc(x.category)}</td><td>${esc(x.expiry)} ${expired ? '<span class="text-rose-600">(Expired)</span>' : ""}</td><td>${esc(x.contact || "—")}</td><td>${esc(x.score)}</td><td>${statusBadge(x.status)}</td><td>${t ? `${esc(t.id)}<br><span class="text-xs text-slate-500">${esc(t.route)}</span>` : "—"}</td><td>${actionHtml}</td></tr>`;
        })
        .join("");

      body.querySelectorAll("[data-toggle-driver]").forEach((btn) =>
        btn.addEventListener("click", async () => {
          const key = btn.dataset.toggleDriver;
          const drivers = state.drivers;
          const drv = drivers.find((item) => (item.id || item.license) === key);
          if (!drv || drv.status === "On Trip") return;
          const nextStatus =
            drv.status === "Suspended" ? "Available" : "Suspended";
          try {
            if (isApiMode()) {
              await apiFetch(`/drivers/${encodeURIComponent(drv.id)}`, {
                method: "PUT",
                body: JSON.stringify({ status: nextStatus }),
              });
              await refreshFromApi();
            } else {
              drv.status = nextStatus;
              state.drivers = drivers;
            }
            addNotification(`Driver ${drv.name} marked ${nextStatus}.`);
            renderAll();
          } catch (err) {
            alert(err.message || "Failed to update driver status.");
          }
        }),
      );

      body.querySelectorAll("[data-del-driver]").forEach((btn) =>
        btn.addEventListener("click", async () => {
          const key = btn.dataset.delDriver;
          const drv = state.drivers.find(
            (item) => (item.id || item.license) === key,
          );
          if (!drv) return;
          if (tripForDriver(drv.name)) {
            alert("Drivers on active trips cannot be deleted.");
            return;
          }
          if (state.trips.some((t) => t.driver === drv.name)) {
            alert(
              "Driver has trip history and cannot be deleted. Suspend or mark Off Duty instead.",
            );
            return;
          }
          try {
            if (isApiMode()) {
              await apiFetch(`/drivers/${encodeURIComponent(drv.id)}`, {
                method: "DELETE",
              });
              await refreshFromApi();
            } else {
              state.drivers = state.drivers.filter(
                (item) => item.license !== drv.license,
              );
            }
            addNotification(`Driver ${drv.name} removed.`);
            renderAll();
          } catch (err) {
            alert(err.message || "Failed to delete driver.");
          }
        }),
      );
    }
    refreshIcons();
  }

  function fillSelects() {
    const availVehicles = state.vehicles.filter((x) => x.status === "Available");
    const eligDrivers = state.drivers.filter(driverEligible);

    if ($("#dispatch-vehicle")) {
      $("#dispatch-vehicle").innerHTML = availVehicles.length
        ? availVehicles
            .map(
              (x) =>
                `<option value="${esc(x.reg)}">${esc(x.reg)} — ${esc(x.model)} (${x.capacity} kg)</option>`,
            )
            .join("")
        : '<option value="">No vehicles available</option>';
    }

    if ($("#dispatch-driver")) {
      $("#dispatch-driver").innerHTML = eligDrivers.length
        ? eligDrivers
            .map((x) => `<option value="${esc(x.name)}">${esc(x.name)}</option>`)
            .join("")
        : '<option value="">No eligible drivers</option>';
    }

    const activeVehiclesForMaint = state.vehicles.filter(
      (x) => x.status !== "Retired" && x.status !== "On Trip",
    );
    if ($("#maintenance-vehicle")) {
      $("#maintenance-vehicle").innerHTML = activeVehiclesForMaint.length
        ? activeVehiclesForMaint
            .map(
              (x) =>
                `<option value="${esc(x.reg)}">${esc(x.reg)} — ${esc(x.model)} (${esc(x.status)})</option>`,
            )
            .join("")
        : '<option value="">No eligible vehicles</option>';
    }

    const allVehicles = state.vehicles
      .map(
        (x) =>
          `<option value="${esc(x.reg)}">${esc(x.reg)} — ${esc(x.model)}</option>`,
      )
      .join("");
    if ($("#expense-vehicle")) {
      $("#expense-vehicle").innerHTML =
        allVehicles || '<option value="">No vehicles registered</option>';
    }
  }

  function openCompleteTripModal(tripId) {
    const trip = state.trips.find((t) => t.id === tripId);
    if (!trip) return;
    const vehicle = state.vehicles.find((v) => v.reg === trip.vehicle);
    const currentOdo = Number(vehicle?.odometer || 0);

    $("#completeTripError").textContent = "";
    $("#ct-trip-id").value = trip.id;
    $("#ct-summary").textContent = `${trip.id} · ${trip.route} (${trip.vehicle})`;
    $("#ct-end-odometer").min = String(currentOdo);
    $("#ct-end-odometer").value = String(currentOdo + Number(trip.distance || 0));
    $("#ct-fuel").value = "0";
    $("#ct-revenue").value = String(Number(trip.revenue || 0));
    $("#completeTripModal").showModal();
  }

  function renderActiveTrips() {
    const list = $("#activeTripsList");
    if (!list) return;
    const active = activeTrips();
    const canAct = roleIs("Admin", "Fleet Manager", "Driver");

    list.innerHTML = active.length
      ? active
          .map(
            (t) =>
              `<li class="trip-card"><div class="flex justify-between"><strong class="text-indigo-600">${esc(t.id)}</strong>${statusBadge(t.status)}</div><p>${esc(t.route)}</p><p>${esc(t.vehicle)} · ${esc(t.driver)}</p>${canAct ? `<div class="mt-3 flex gap-2"><button data-complete="${esc(t.id)}" class="btn-secondary text-xs">Complete</button><button data-cancel="${esc(t.id)}" class="btn-secondary text-xs">Cancel</button></div>` : ""}</li>`,
          )
          .join("")
      : '<li class="text-sm text-slate-400">No active dispatches.</li>';

    list.querySelectorAll("[data-complete]").forEach((b) =>
      b.addEventListener("click", () => openCompleteTripModal(b.dataset.complete)),
    );

    list.querySelectorAll("[data-cancel]").forEach((b) =>
      b.addEventListener("click", async () => {
        const id = b.dataset.cancel;
        try {
          if (isApiMode()) {
            await apiFetch(`/trips/${encodeURIComponent(id)}/cancel`, {
              method: "PUT",
            });
            await refreshFromApi();
          } else {
            const trips = state.trips;
            const trip = trips.find((x) => x.id === id);
            if (!trip) return;
            trip.status = "Cancelled";
            state.trips = trips;
            syncTripStatuses();
          }
          addNotification(`${id} marked Cancelled.`);
          renderAll();
        } catch (err) {
          alert(err.message || "Failed to cancel trip.");
        }
      }),
    );
  }

  function initCompleteTripModal() {
    $("#completeTripForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const err = $("#completeTripError");
      err.textContent = "";

      const id = $("#ct-trip-id").value;
      const trip = state.trips.find((t) => t.id === id);
      if (!trip) return;

      const vehicle = state.vehicles.find((v) => v.reg === trip.vehicle);
      const currentOdo = Number(vehicle?.odometer || 0);
      const endOdometer = Number($("#ct-end-odometer").value);
      const fuelConsumed = Number($("#ct-fuel").value);
      const revenue = Number($("#ct-revenue").value);

      if (!Number.isFinite(endOdometer) || endOdometer < currentOdo) {
        err.textContent = `End odometer must be at least ${currentOdo} km.`;
        return;
      }
      if (!Number.isFinite(fuelConsumed) || fuelConsumed < 0) {
        err.textContent = "Fuel consumed must be 0 or greater.";
        return;
      }
      if (!Number.isFinite(revenue) || revenue < 0) {
        err.textContent = "Revenue must be 0 or greater.";
        return;
      }

      try {
        if (isApiMode()) {
          await apiFetch(`/trips/${encodeURIComponent(id)}/complete`, {
            method: "PUT",
            body: JSON.stringify({ endOdometer, fuelConsumed, revenue }),
          });
          await refreshFromApi();
        } else {
          const trips = state.trips;
          const target = trips.find((t) => t.id === id);
          if (!target) return;
          target.status = "Completed";
          target.fuelConsumed = fuelConsumed;
          target.revenue = revenue;
          state.trips = trips;

          const vehicles = state.vehicles;
          const v = vehicles.find((x) => x.reg === target.vehicle);
          if (v) {
            v.odometer = endOdometer;
            state.vehicles = vehicles;
          }

          if (fuelConsumed > 0) {
            const expenses = state.expenses;
            expenses.push({
              vehicle: target.vehicle,
              type: "Fuel",
              amount: +(fuelConsumed * 90).toFixed(2),
              litres: fuelConsumed,
              date: todayLocal(),
            });
            state.expenses = expenses;
          }
          syncTripStatuses();
        }

        $("#completeTripModal").close();
        addNotification(`${id} marked Completed.`);
        renderAll();
      } catch (apiErr) {
        err.textContent = apiErr.message || "Failed to complete trip.";
      }
    });
  }

  function initDispatch() {
    const form = $("#dispatchForm");
    if (!form) return;

    form.addEventListener("reset", () => {
      $("#dispatchError").textContent = "";
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const err = $("#dispatchError");
      err.textContent = "";

      const vehicle = state.vehicles.find(
        (v) => v.reg === $("#dispatch-vehicle").value,
      );
      const driver = state.drivers.find(
        (d) => d.name === $("#dispatch-driver").value,
      );
      const rawWeight = $("#dispatch-weight").value;
      const weight = Number(rawWeight);
      const distance = Number($("#dispatch-distance").value);
      const revenue = Number($("#dispatch-revenue").value);
      const src = $("#dispatch-source").value.trim();
      const dest = $("#dispatch-destination").value.trim();

      if (!vehicle || vehicle.status !== "Available") {
        err.textContent = "Please select an Available vehicle.";
        return;
      }
      if (driver?.status === "Suspended") {
        err.textContent =
          "Suspended drivers cannot drive or be assigned to trips.";
        return;
      }
      if (!driverEligible(driver)) {
        err.textContent =
          "Driver is not eligible. The driver must be Available with a valid, non-expired license.";
        return;
      }
      if (!src || !dest) {
        err.textContent = "Source and destination are required.";
        return;
      }
      if (rawWeight.trim() === "" || !Number.isFinite(weight) || weight < 0) {
        err.textContent =
          "Cargo weight must be a valid, non-negative numeric value.";
        return;
      }
      if (weight > Number(vehicle.capacity)) {
        err.textContent = `Cargo weight ${weight} kg exceeds ${vehicle.reg}'s maximum capacity of ${vehicle.capacity} kg.`;
        return;
      }
      if (!Number.isFinite(distance) || distance < 0) {
        err.textContent = "Distance must be a valid non-negative number.";
        return;
      }
      if (!Number.isFinite(revenue) || revenue < 0) {
        err.textContent = "Revenue must be a valid non-negative number.";
        return;
      }

      try {
        let tripLabel = "";
        if (isApiMode()) {
          const created = await apiFetch("/trips", {
            method: "POST",
            body: JSON.stringify({
              vehicleId: vehicle.id,
              driverId: driver.id,
              source: src,
              destination: dest,
              cargoWeight: weight,
              distance,
              revenue,
            }),
          });
          await apiFetch(`/trips/${encodeURIComponent(created.id)}/dispatch`, {
            method: "PUT",
          });
          tripLabel = created.id;
          await refreshFromApi();
        } else {
          const trips = state.trips;
          const id = `TRP-${
            Math.max(
              ...trips.map((t) => Number(String(t.id).replace(/\D/g, "")) || 0),
              2408,
            ) + 1
          }`;
          trips.push({
            id,
            route: `${src} → ${dest}`,
            vehicle: vehicle.reg,
            driver: driver.name,
            distance,
            cargoWeight: weight,
            revenue,
            fuelConsumed: 0,
            date: todayLocal(),
            status: "Dispatched",
          });
          state.trips = trips;
          syncTripStatuses();
          tripLabel = id;
        }

        addNotification(`New Trip ${tripLabel} Dispatched: ${src} → ${dest}`);
        form.reset();
        renderAll();
      } catch (apiErr) {
        err.textContent = apiErr.message || "Failed to dispatch trip.";
      }
    });
  }

  function renderExpenses() {
    const body = $("#expensesTableBody");
    if (!body) return;
    body.innerHTML = state.expenses
      .slice()
      .reverse()
      .map(
        (e) =>
          `<tr><td class="font-semibold">${esc(e.vehicle)}</td><td>${esc(e.type)}</td><td>${formatMoney(e.amount)}</td><td>${e.type === "Fuel" ? `${Number(e.litres || 0)} L` : "—"}</td><td>${esc(e.date)}</td></tr>`,
      )
      .join("");
    $("#expenseTotal").textContent = formatMoney(
      state.expenses.reduce((s, e) => s + Number(e.amount || 0), 0),
    );
  }

  function syncExpenseLitresField() {
    const typeEl = $("#expense-type");
    const litresEl = $("#expense-litres");
    if (!typeEl || !litresEl) return;
    const isFuel = typeEl.value === "Fuel";
    litresEl.disabled = !isFuel;
    litresEl.required = isFuel;
    if (!isFuel) litresEl.value = "";
  }

  function initExpenses() {
    $("#expense-date") && ($("#expense-date").value = todayLocal());
    $("#expense-type")?.addEventListener("change", syncExpenseLitresField);
    syncExpenseLitresField();

    $("#expenseForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const err = $("#expenseError");
      err.textContent = "";

      const reg = $("#expense-vehicle").value;
      const vehicle = state.vehicles.find((v) => v.reg === reg);
      if (!vehicle) {
        err.textContent = "Please select a registered vehicle.";
        return;
      }

      const type = $("#expense-type").value;
      const amount = Number($("#expense-amount").value);
      const litres = type === "Fuel" ? Number($("#expense-litres").value || 0) : 0;
      const date = $("#expense-date").value || todayLocal();

      if (!Number.isFinite(amount) || amount < 0) {
        err.textContent = "Amount must be a non-negative number.";
        return;
      }
      if (type === "Fuel" && (!Number.isFinite(litres) || litres <= 0)) {
        err.textContent = "Fuel expenses must include positive litres.";
        return;
      }

      try {
        if (isApiMode()) {
          if (type === "Fuel") {
            await apiFetch("/fuel", {
              method: "POST",
              body: JSON.stringify({
                vehicleId: vehicle.id,
                litres,
                cost: amount,
                distance: 0,
                date,
              }),
            });
          } else {
            await apiFetch("/expenses", {
              method: "POST",
              body: JSON.stringify({
                vehicleId: vehicle.id,
                category: type,
                amount,
                date,
              }),
            });
          }
          await refreshFromApi();
        } else {
          const arr = state.expenses;
          arr.push({ vehicle: reg, type, amount, litres, date });
          state.expenses = arr;
        }

        addNotification(`${type} expense logged for ${reg}.`);
        e.target.reset();
        $("#expense-date").value = todayLocal();
        syncExpenseLitresField();
        renderAll();
      } catch (apiErr) {
        err.textContent = apiErr.message || "Failed to log expense.";
      }
    });
  }

  function renderMaintenance() {
    const body = $("#maintenanceTableBody");
    if (!body) return;
    const canClose = roleIs("Admin", "Fleet Manager", "Safety Officer");

    body.innerHTML = state.maintenance
      .slice()
      .reverse()
      .map((m, revIdx) => {
        const key = m.id || String(state.maintenance.length - 1 - revIdx);
        const action =
          m.status === "Open" && canClose
            ? `<button data-close-maint="${esc(key)}" class="btn-secondary py-1 px-2 text-xs">Close</button>`
            : "—";
        return `<tr><td class="font-semibold">${esc(m.vehicle)}</td><td>${esc(m.description)}</td><td>${formatMoney(m.cost)}</td><td>${statusBadge(m.status)}</td><td>${esc(m.date)}</td><td>${action}</td></tr>`;
      })
      .join("");

    body.querySelectorAll("[data-close-maint]").forEach((btn) =>
      btn.addEventListener("click", async () => {
        const key = btn.dataset.closeMaint;
        const list = state.maintenance;
        const record = list.find((m, idx) => (m.id || String(idx)) === key);
        if (!record || record.status === "Closed") return;

        try {
          if (isApiMode()) {
            await apiFetch(
              `/maintenance/${encodeURIComponent(record.id)}/close`,
              { method: "PUT" },
            );
            await refreshFromApi();
          } else {
            record.status = "Closed";
            state.maintenance = list;

            const remainingOpen = list.some(
              (m) => m.vehicle === record.vehicle && m.status === "Open",
            );
            if (!remainingOpen) {
              const vehicles = state.vehicles;
              const v = vehicles.find((x) => x.reg === record.vehicle);
              if (v && v.status === "In Shop") {
                v.status = "Available";
                state.vehicles = vehicles;
              }
            }
          }
          addNotification(`Maintenance closed for ${record.vehicle}.`);
          renderAll();
        } catch (err) {
          alert(err.message || "Failed to close maintenance record.");
        }
      }),
    );
  }

  function initMaintenance() {
    $("#maintenanceForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const err = $("#maintenanceError");
      err.textContent = "";

      const reg = $("#maintenance-vehicle").value;
      const vehicle = state.vehicles.find((x) => x.reg === reg);
      if (!vehicle) {
        err.textContent = "No eligible vehicle selected.";
        return;
      }

      const description = $("#maintenance-description").value.trim();
      const cost = Number($("#maintenance-cost").value);
      const status = $("#maintenance-status").value;

      if (description.length < 3) {
        err.textContent = "Description must be at least 3 characters.";
        return;
      }
      if (!Number.isFinite(cost) || cost < 0) {
        err.textContent = "Cost must be a non-negative number.";
        return;
      }
      if (status === "Open" && vehicle.status === "On Trip") {
        err.textContent = "Cannot put a vehicle currently On Trip into maintenance.";
        return;
      }
      if (status === "Open" && vehicle.status === "Retired") {
        err.textContent = "Cannot open maintenance on a Retired vehicle.";
        return;
      }

      const date = todayLocal();
      try {
        if (isApiMode()) {
          await apiFetch("/maintenance", {
            method: "POST",
            body: JSON.stringify({
              vehicleId: vehicle.id,
              description,
              cost,
              status,
              date,
            }),
          });
          await refreshFromApi();
        } else {
          const arr = state.maintenance;
          const id = `MNT-${
            Math.max(
              ...arr.map((m) => Number(String(m.id || "").replace(/\D/g, "")) || 0),
              arr.length,
            ) + 1
          }`;
          arr.push({ id, vehicle: reg, description, cost, status, date });
          state.maintenance = arr;

          const expenses = state.expenses;
          expenses.push({
            vehicle: reg,
            type: "Maintenance",
            amount: cost,
            litres: 0,
            date,
          });
          state.expenses = expenses;

          if (status === "Open") {
            const vehicles = state.vehicles;
            const v = vehicles.find((x) => x.reg === reg);
            if (v) {
              v.status = "In Shop";
              state.vehicles = vehicles;
            }
          }
        }

        addNotification(`Maintenance record added for ${reg}.`);
        e.target.reset();
        renderAll();
      } catch (apiErr) {
        err.textContent = apiErr.message || "Failed to save maintenance record.";
      }
    });
  }

  let charts = {};

  function chartTheme() {
    const dark = document.documentElement.classList.contains("dark");
    return {
      tick: dark ? "#94a3b8" : "#475569",
      grid: dark ? "rgba(148,163,184,.12)" : "rgba(100,116,139,.15)",
    };
  }

  function formatMonthLabel(ym) {
    const [y, m] = ym.split("-").map(Number);
    const localDate = new Date(y, (m || 1) - 1, 1);
    return localDate.toLocaleString("en", { month: "short", year: "2-digit" });
  }

  function drawChart(id, type, labels, data, label) {
    const canvas = $(`#${id}`);
    if (!canvas || typeof Chart === "undefined") return;
    charts[id]?.destroy();
    const th = chartTheme();
    charts[id] = new Chart(canvas, {
      type,
      data: {
        labels,
        datasets: [
          {
            label,
            data,
            borderWidth: 2,
            borderColor: "#4f46e5",
            backgroundColor: "rgba(79,70,229,.55)",
            borderRadius: 6,
            tension: 0.3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: th.tick }, grid: { display: false } },
          y: {
            beginAtZero: true,
            ticks: { color: th.tick },
            grid: { color: th.grid },
          },
        },
      },
    });
  }

  function renderAnalytics() {
    const completed = state.trips.filter((t) => t.status === "Completed");
    const currentMonth = todayLocal().slice(0, 7);
    const monthSet = new Set(
      completed
        .map((t) => String(t.date || "").slice(0, 7))
        .filter((ym) => /^\d{4}-\d{2}$/.test(ym)),
    );
    monthSet.add(currentMonth);
    const months = Array.from(monthSet).sort().slice(-12);

    const revenueByMonth = months.map((m) =>
      completed
        .filter((t) => String(t.date || "").startsWith(m))
        .reduce((s, t) => s + Number(t.revenue || 0), 0),
    );
    const currentMonthRevenue =
      revenueByMonth[months.indexOf(currentMonth)] ?? 0;

    const cats = ["Fuel", "Maintenance", "Toll", "Insurance", "Other"];
    const costs = cats.map((c) =>
      state.expenses
        .filter((e) => e.type === c)
        .reduce((s, e) => s + Number(e.amount || 0), 0),
    );

    const distUnit = load(KEYS.distance, "km");
    const distFactor = distUnit === "mi" ? KM_TO_MI : 1;
    const effUnitLabel = `${distUnit}/L`;

    const vehicleRevenue = state.vehicles
      .map((v) => ({
        reg: v.reg,
        val: completed
          .filter((t) => t.vehicle === v.reg)
          .reduce((s, t) => s + Number(t.revenue || 0), 0),
      }))
      .sort((a, b) => b.val - a.val)
      .slice(0, 5);

    const eff = state.vehicles.map((v) => {
      const vCompleted = completed.filter((t) => t.vehicle === v.reg);
      const dist = vCompleted.reduce((s, t) => s + Number(t.distance || 0), 0);
      const tripFuel = vCompleted.reduce(
        (s, t) => s + Number(t.fuelConsumed || 0),
        0,
      );
      const expenseLitres = state.expenses
        .filter((e) => e.vehicle === v.reg && e.type === "Fuel")
        .reduce((s, e) => s + Number(e.litres || 0), 0);
      const litres = tripFuel > 0 ? tripFuel : dist > 0 ? expenseLitres : 0;
      return {
        reg: v.reg,
        val: litres > 0 ? (dist * distFactor) / litres : 0,
      };
    });

    const roi = state.vehicles.map((v) => {
      const rev = completed
        .filter((t) => t.vehicle === v.reg)
        .reduce((s, t) => s + Number(t.revenue || 0), 0);
      const cost = state.expenses
        .filter((e) => e.vehicle === v.reg)
        .reduce((s, e) => s + Number(e.amount || 0), 0);
      return {
        reg: v.reg,
        val: Number(v.acquisitionCost)
          ? ((rev - cost) / Number(v.acquisitionCost)) * 100
          : 0,
      };
    });

    const totalRev = completed.reduce((s, t) => s + Number(t.revenue || 0), 0);
    const opCost = state.expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const completedTripFuel = completed.reduce(
      (s, t) => s + Number(t.fuelConsumed || 0),
      0,
    );
    const totalDist = completed.reduce((s, t) => s + Number(t.distance || 0), 0);
    const fallbackLitres = state.expenses
      .filter((e) => e.type === "Fuel")
      .reduce((s, e) => s + Number(e.litres || 0), 0);
    const fuelDenominator =
      completedTripFuel > 0 ? completedTripFuel : fallbackLitres;
    const fleetEfficiency =
      fuelDenominator > 0 ? (totalDist * distFactor) / fuelDenominator : 0;

    const acq = state.vehicles.reduce(
      (s, v) => s + Number(v.acquisitionCost || 0),
      0,
    );
    const fleetRoi = acq ? ((totalRev - opCost) / acq) * 100 : 0;

    if ($("#analyticsKpis")) {
      $("#analyticsKpis").innerHTML = [
        kpi("Current Month Rev.", formatMoney(currentMonthRevenue)),
        kpi("Operational Cost", formatMoney(opCost)),
        kpi("Fuel Utilization", `${fleetEfficiency.toFixed(2)} ${effUnitLabel}`),
        kpi("Fleet ROI", `${fleetRoi.toFixed(2)}%`),
      ].join("");
    }

    // Only draw Chart.js instances while analytics view is visible (avoids 0x0 hidden canvas bugs)
    if (!$("#view-analytics")?.classList.contains("active")) return;

    const rate = RATES[load(KEYS.currency, "INR")] ?? 1;
    drawChart(
      "revenueChart",
      "line",
      months.map(formatMonthLabel),
      revenueByMonth.map((v) => +(v * rate).toFixed(2)),
      "Revenue",
    );
    drawChart(
      "costChart",
      "bar",
      cats,
      costs.map((v) => +(v * rate).toFixed(2)),
      "Cost",
    );
    drawChart(
      "topVehiclesChart",
      "bar",
      vehicleRevenue.map((x) => x.reg),
      vehicleRevenue.map((x) => +(x.val * rate).toFixed(2)),
      "Revenue",
    );
    drawChart(
      "fuelChart",
      "bar",
      eff.map((x) => x.reg),
      eff.map((x) => Number(x.val.toFixed(2))),
      effUnitLabel,
    );
    drawChart(
      "roiChart",
      "bar",
      roi.map((x) => x.reg),
      roi.map((x) => Number(x.val.toFixed(2))),
      "ROI %",
    );
  }

  function csvCell(val) {
    const raw = String(val ?? "");
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  }

  function exportCSV() {
    const c = load(KEYS.currency, "INR");
    const rate = RATES[c] ?? 1;
    const distUnit = load(KEYS.distance, "km");
    const distFactor = distUnit === "mi" ? KM_TO_MI : 1;

    const rows = state.trips.filter((t) => t.status === "Completed");
    const lines = [
      [
        "Trip",
        "Route",
        "Vehicle",
        "Driver",
        `Distance (${distUnit})`,
        `Revenue (${c})`,
        "Date",
      ].join(","),
      ...rows.map((t) =>
        [
          csvCell(t.id),
          csvCell(t.route),
          csvCell(t.vehicle),
          csvCell(t.driver),
          +(Number(t.distance || 0) * distFactor).toFixed(2),
          +(Number(t.revenue || 0) * rate).toFixed(2),
          csvCell(t.date),
        ].join(","),
      ),
    ];

    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "transitops-completed-trips.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function addNotification(text) {
    const n = state.notifications;
    n.unshift({ text, time: nowTime() });
    state.notifications = n;
    renderNotifications();
  }

  function renderNotifications() {
    const list = state.notifications;
    const container = $("#notificationsList");
    if (!container) return;
    $("#notificationDot")?.classList.toggle("hidden", !list.length);
    container.innerHTML = list.length
      ? list
          .map(
            (n) =>
              `<li class="border-b border-slate-100 pb-2 dark:border-slate-800"><p class="font-medium">${esc(n.text)}</p><span class="text-[10px] text-slate-400">${esc(n.time)}</span></li>`,
          )
          .join("")
      : '<li class="py-4 text-center text-slate-400">No new notifications.</li>';
  }

  function initNotifications() {
    $("#notificationBtn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      $("#notificationDropdown").classList.toggle("hidden");
    });
    document.addEventListener("click", (e) => {
      const d = $("#notificationDropdown");
      if (d && !d.contains(e.target)) d.classList.add("hidden");
    });
    $("#clearNotificationsBtn")?.addEventListener("click", () => {
      state.notifications = [];
      renderNotifications();
    });
    renderNotifications();
  }

  function getUserLocks() {
    const allLocks = load(KEYS.profileLocks, {});
    const email = (state.session?.email || "default").toLowerCase();
    return allLocks[email] || { nameChanged: false, emailChanged: false };
  }

  function setUserLocks(locks) {
    const allLocks = load(KEYS.profileLocks, {});
    const email = (state.session?.email || "default").toLowerCase();
    allLocks[email] = locks;
    save(KEYS.profileLocks, allLocks);
  }

  function populateProfileForms() {
    const p = state.profile;
    const role = state.session?.role || "";
    const locks = isApiMode()
      ? { nameChanged: false, emailChanged: false }
      : getUserLocks();

    $("#profileNameDisplay").textContent = p.name;
    $("#profileRoleDisplay").textContent = role;
    $("#modalProfileName").textContent = p.name;
    $("#modalProfileRole").textContent = role;

    ["#p-name", "#s-name"].forEach((sel) => {
      const el = $(sel);
      if (el) {
        el.value = p.name;
        el.disabled = locks.nameChanged;
      }
    });

    ["#p-email", "#s-email"].forEach((sel) => {
      const el = $(sel);
      if (el) {
        el.value = p.email;
        el.disabled = locks.emailChanged;
      }
    });

    ["#p-role", "#s-role"].forEach((sel) => {
      const el = $(sel);
      if (el) el.value = role;
    });

    $("#p-name-note").textContent = $("#s-name-note").textContent = isApiMode()
      ? "Changes save directly to your account."
      : locks.nameChanged
        ? "Display name has already been changed once and is locked."
        : "Display name can be changed once in offline mode.";

    $("#p-email-note").textContent = $("#s-email-note").textContent = isApiMode()
      ? "Changes save directly to your account."
      : locks.emailChanged
        ? "Email has already been changed once and is locked."
        : "Email can be changed once in offline mode.";

    $("#settingsProfileName").textContent = p.name;
    $("#settingsProfileEmail").textContent = p.email;
  }

  async function saveProfileFrom(nameSel, emailSel, msgSel) {
    const p = state.profile;
    const name = $(nameSel).value.trim();
    const email = $(emailSel).value.trim().toLowerCase();
    const msg = $(msgSel);
    msg.textContent = "";

    if (name.length < 2) {
      msg.textContent = "Display name must be at least 2 characters.";
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      msg.textContent = "Please enter a valid email address.";
      return false;
    }

    if (isApiMode()) {
      try {
        const updated = await apiFetch("/auth/profile", {
          method: "PUT",
          body: JSON.stringify({ name, email }),
        });
        state.profile = { name: updated.name, email: updated.email };
        populateProfileForms();
        addNotification(`Profile updated: ${updated.name}`);
        return true;
      } catch (err) {
        msg.textContent = err.message || "Failed to update profile.";
        return false;
      }
    }

    const locks = getUserLocks();
    if (locks.nameChanged && name !== p.name) {
      msg.textContent = "Display name can only be changed once.";
      return false;
    }
    if (locks.emailChanged && email !== p.email) {
      msg.textContent = "Email address can only be changed once.";
      return false;
    }

    const oldEmail = (state.session?.email || "default").toLowerCase();
    if (!locks.nameChanged && name !== p.name) {
      p.name = name;
      locks.nameChanged = true;
    }
    if (!locks.emailChanged && email !== p.email) {
      p.email = email;
      locks.emailChanged = true;
    }

    const allLocks = load(KEYS.profileLocks, {});
    delete allLocks[oldEmail];
    allLocks[p.email.toLowerCase()] = locks;
    save(KEYS.profileLocks, allLocks);

    state.profile = p;
    populateProfileForms();
    addNotification(`Profile updated: ${p.name}`);
    return true;
  }

  function initProfileListeners() {
    $("#profileBtn")?.addEventListener("click", () => {
      $("#profileMessage").textContent = "";
      populateProfileForms();
      $("#profileModal").showModal();
      refreshIcons();
    });
    $("#profileForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (await saveProfileFrom("#p-name", "#p-email", "#profileMessage")) {
        $("#profileModal").close();
      }
    });
    $("#settingsProfileForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      await saveProfileFrom("#s-name", "#s-email", "#settingsProfileMessage");
    });
  }

  function renderConversions() {
    const n = (s) => {
      const raw = $(s)?.value;
      if (!raw || raw.trim() === "") return 0;
      const val = Number(raw);
      return Number.isFinite(val) && val >= 0 ? val : 0;
    };
    $("#conv-inr-result").textContent = formatMoney(n("#conv-inr"));
    $("#conv-usd-result").textContent =
      `₹${(n("#conv-usd") / RATES.USD).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
    $("#conv-eur-result").textContent =
      `₹${(n("#conv-eur") / RATES.EUR).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
    $("#conv-gbp-result").textContent =
      `₹${(n("#conv-gbp") / RATES.GBP).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
    $("#conv-km-result").textContent =
      `${(n("#conv-km") * KM_TO_MI).toFixed(2)} mi`;
    $("#conv-mi-result").textContent =
      `${(n("#conv-mi") / KM_TO_MI).toFixed(2)} km`;
  }

  function initSettings() {
    $("#currencySelect").value = load(KEYS.currency, "INR");
    $("#distanceSelect").value = load(KEYS.distance, "km");
    $("#currencySelect").addEventListener("change", (e) => {
      save(KEYS.currency, e.target.value);
      renderAll();
      renderConversions();
    });
    $("#distanceSelect").addEventListener("change", (e) => {
      save(KEYS.distance, e.target.value);
      renderAll();
    });
    [
      "#conv-inr",
      "#conv-usd",
      "#conv-eur",
      "#conv-gbp",
      "#conv-km",
      "#conv-mi",
    ].forEach((s) => $(s)?.addEventListener("input", renderConversions));
    renderConversions();

    $("#logoutBtn")?.addEventListener("click", () => {
      state.session = null;
      location.reload();
    });
  }

  function initModals() {
    $$("[data-close]").forEach((b) =>
      b.addEventListener("click", () => b.closest("dialog").close()),
    );

    $("#addVehicleBtn")?.addEventListener("click", () => {
      $("#vehicleForm")?.reset();
      $("#vehicleFormError").textContent = "";
      $("#vehicleModal").showModal();
    });

    $("#addDriverBtn")?.addEventListener("click", () => {
      $("#driverForm")?.reset();
      $("#driverFormError").textContent = "";
      $("#driverModal").showModal();
    });

    $("#vehicleForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = $("#vehicleFormError");
      errEl.textContent = "";

      const reg = $("#v-reg").value.trim().toUpperCase();
      const model = $("#v-model").value.trim();
      const type = $("#v-type").value.trim();
      const capacity = Number($("#v-capacity").value);
      const odometer = Number($("#v-odometer").value);
      const acquisitionCost = Number($("#v-acquisition").value);
      const region = $("#v-region").value.trim();
      const status = $("#v-status").value;

      if (reg.length < 2 || !model || !type || !region) {
        errEl.textContent = "All vehicle text fields are required.";
        return;
      }
      if (state.vehicles.some((v) => v.reg.toUpperCase() === reg)) {
        errEl.textContent = "Vehicle registration numbers must be unique.";
        return;
      }
      if (
        !Number.isFinite(capacity) ||
        capacity < 0 ||
        !Number.isFinite(odometer) ||
        odometer < 0 ||
        !Number.isFinite(acquisitionCost) ||
        acquisitionCost < 0
      ) {
        errEl.textContent =
          "Capacity, odometer, and acquisition cost must be valid non-negative numbers.";
        return;
      }

      try {
        if (isApiMode()) {
          await apiFetch("/vehicles", {
            method: "POST",
            body: JSON.stringify({
              registrationNumber: reg,
              model,
              type,
              capacity,
              odometer,
              acquisitionCost,
              region,
              status,
            }),
          });
          await refreshFromApi();
        } else {
          const arr = state.vehicles;
          arr.push({
            reg,
            model,
            type,
            capacity,
            odometer,
            acquisitionCost,
            region,
            status,
          });
          state.vehicles = arr;
        }
        addNotification(`Vehicle ${reg} registered.`);
        $("#vehicleModal").close();
        e.target.reset();
        renderAll();
      } catch (apiErr) {
        errEl.textContent = apiErr.message || "Failed to save vehicle.";
      }
    });

    $("#driverForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = $("#driverFormError");
      errEl.textContent = "";

      const name = $("#d-name").value.trim();
      const license = $("#d-license").value.trim().toUpperCase();
      const category = $("#d-category").value.trim();
      const expiry = $("#d-expiry").value;
      const contact = $("#d-contact").value.trim();
      const score = Number($("#d-score").value);
      const status = $("#d-status").value;

      if (name.length < 2 || license.length < 2 || !category || !expiry) {
        errEl.textContent = "Please fill all required driver fields.";
        return;
      }
      if (state.drivers.some((d) => d.license.toUpperCase() === license)) {
        errEl.textContent = "License number is already registered.";
        return;
      }
      if (!Number.isFinite(score) || score < 0 || score > 100) {
        errEl.textContent = "Safety score must be between 0 and 100.";
        return;
      }

      try {
        if (isApiMode()) {
          await apiFetch("/drivers", {
            method: "POST",
            body: JSON.stringify({
              name,
              licenseNumber: license,
              licenseCategory: category,
              licenseExpiry: expiry,
              phone: contact || null,
              safetyScore: score,
              status,
            }),
          });
          await refreshFromApi();
        } else {
          const arr = state.drivers;
          arr.push({ name, license, category, expiry, contact, score, status });
          state.drivers = arr;
        }
        addNotification(`Driver ${name} registered.`);
        $("#driverModal").close();
        e.target.reset();
        renderAll();
      } catch (apiErr) {
        errEl.textContent = apiErr.message || "Failed to save driver.";
      }
    });
  }

  function applyGlobalSearch() {
    const q = ($("#globalSearch")?.value || "").trim().toLowerCase();
    $$("tbody tr").forEach((r) => {
      const isEmptyNotice = r.querySelector("td[colspan]");
      if (isEmptyNotice) return;
      r.classList.toggle("hidden", !!q && !r.textContent.toLowerCase().includes(q));
    });
    $$("#currentVehiclesGrid .trip-card, #currentDriversGrid .trip-card, #activeTripsList .trip-card").forEach(
      (card) => {
        card.classList.toggle(
          "hidden",
          !!q && !card.textContent.toLowerCase().includes(q),
        );
      },
    );
  }

  function renderAll() {
    syncTripStatuses();
    renderKPIs();
    renderDashboardTrips();
    renderVehicles();
    renderDrivers();
    renderAnalytics();
    fillSelects();
    renderActiveTrips();
    renderExpenses();
    renderMaintenance();
    populateProfileForms();
    applyGlobalSearch();
    refreshIcons();
  }

  function showLogin(message = "") {
    $("#appShell").classList.add("hidden");
    $("#appShell").classList.remove("flex");
    $("#loginScreen").classList.remove("hidden");
    if (message && $("#loginMessage")) {
      $("#loginMessage").textContent = message;
    }
  }

  function updateConnectionStatus() {
    const el = $("#connectionStatus");
    if (!el) return;
    if (isApiMode()) {
      el.innerHTML =
        '<span class="pulse-dot h-2 w-2 rounded-full bg-green-500"></span>Connected to API';
    } else {
      el.innerHTML =
        '<span class="pulse-dot h-2 w-2 rounded-full bg-amber-500"></span>Offline Demo Mode';
    }
  }

  async function showApp() {
    $("#loginScreen").classList.add("hidden");
    $("#appShell").classList.remove("hidden");
    $("#appShell").classList.add("flex");
    updateConnectionStatus();
    if (isApiMode()) {
      try {
        await refreshFromApi();
      } catch {
        return;
      }
    }
    applyRBAC();
    renderAll();
  }

  function startDemoSession(email, role) {
    const nameFromEmail = email.split("@")[0].replace(/[._-]+/g, " ");
    const displayName =
      email === "a.morgan@transitops.com"
        ? "A. Morgan"
        : nameFromEmail.replace(/\b\w/g, (c) => c.toUpperCase());
    state.session = {
      mode: "demo",
      email,
      name: displayName || "Fleet User",
      role,
    };
    showApp();
  }

  function initLogin() {
    const emailEl = $("#loginEmail");
    const passEl = $("#loginPassword");
    const roleEl = $("#loginRole");
    const msgEl = $("#loginMessage");

    $("#demoLoginBtn")?.addEventListener("click", () => {
      const email = emailEl.value.trim().toLowerCase() || "a.morgan@transitops.com";
      msgEl.textContent = "";
      startDemoSession(email, roleEl.value);
    });

    $("#loginForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      msgEl.textContent = "";
      const email = emailEl.value.trim().toLowerCase();
      const password = passEl.value;

      if (!password) {
        startDemoSession(email, roleEl.value);
        return;
      }

      try {
        const res = await fetch(`${getApiBase()}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          msgEl.textContent = data.error || "Invalid email or password.";
          return;
        }
        state.session = {
          mode: "api",
          token: data.token,
          email: data.user.email,
          name: data.user.name,
          role: data.user.role,
        };
        await showApp();
      } catch {
        msgEl.textContent =
          "Backend API unreachable. Start the server or click 'Continue in Offline Demo Mode'.";
      }
    });
  }

  function initListeners() {
    $("#exportCsvBtn")?.addEventListener("click", exportCSV);
    $("#globalSearch")?.addEventListener("input", applyGlobalSearch);
  }

  document.addEventListener("DOMContentLoaded", () => {
    seedDemoData();
    initTheme();
    initNav();
    initLogin();
    initModals();
    initCompleteTripModal();
    initDispatch();
    initExpenses();
    initMaintenance();
    initNotifications();
    initProfileListeners();
    initSettings();
    initListeners();
    if (state.session) showApp();
    refreshIcons();
  });
})();
