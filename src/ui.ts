import type { InventoryStock, Shipment, ShipmentStatus, Warehouse } from "./types/models";
import { filterShipments, filterWarehouses, sortByField } from "./utils/collections";
import { binarySearch, compareSearchPerformance, linearSearch } from "./utils/search";
import {
  getDeclaredValueTotalsByCurrency,
  getInventoryGlobalStats,
  getShipmentTotalsByStatus,
  getShipmentWeightStats,
  getWarehouseOccupancyStats,
} from "./utils/transformations";
import {
  isValidESPostalCode,
  isValidISODate,
  isValidPositiveVolumeM3,
  isValidPositiveWeightKg,
} from "./utils/validations";

type ShipmentFilterKey = "all" | ShipmentStatus;
type WarehouseFilterKey = "all" | "madrid" | "cancun" | "active";

interface TrackFlowDataset {
  shipments: Shipment[];
  warehouses: Warehouse[];
  inventoryStocks: InventoryStock[];
}

let shipments: Shipment[] = [];
let warehouses: Warehouse[] = [];
let inventoryStocks: InventoryStock[] = [];

const kpiGrid = document.querySelector<HTMLDivElement>("#kpi-grid");
const shipmentsGrid = document.querySelector<HTMLDivElement>("#shipments-grid");
const warehousesGrid = document.querySelector<HTMLDivElement>("#warehouses-grid");
const statsGrid = document.querySelector<HTMLDivElement>("#stats-grid");
const shipmentButtons = document.querySelectorAll<HTMLButtonElement>("[data-shipment-filter]");
const warehouseButtons = document.querySelectorAll<HTMLButtonElement>("[data-warehouse-filter]");
const emptyStateTemplate = document.querySelector<HTMLTemplateElement>("#empty-state-template");
const shipmentSearchInput = document.querySelector<HTMLInputElement>("#shipment-search-input");
const shipmentSearchResult = document.querySelector<HTMLDivElement>("#shipment-search-result");
const analyticsExportButton = document.querySelector<HTMLButtonElement>("#analytics-export-button");

let activeShipmentFilter: ShipmentFilterKey = "all";
let activeWarehouseFilter: WarehouseFilterKey = "all";
let shipmentSearchQuery = "";

function assertElements(): void {
  if (!kpiGrid || !shipmentsGrid || !warehousesGrid || !statsGrid || !emptyStateTemplate || !shipmentSearchInput || !shipmentSearchResult || !analyticsExportButton) {
    throw new Error("TrackFlow UI containers are missing in index.html");
  }
}

function requiredElements(): {
  kpiGrid: HTMLDivElement;
  shipmentsGrid: HTMLDivElement;
  warehousesGrid: HTMLDivElement;
  statsGrid: HTMLDivElement;
  emptyStateTemplate: HTMLTemplateElement;
  shipmentSearchInput: HTMLInputElement;
  shipmentSearchResult: HTMLDivElement;
  analyticsExportButton: HTMLButtonElement;
} {
  assertElements();
  return {
    kpiGrid,
    shipmentsGrid,
    warehousesGrid,
    statsGrid,
    emptyStateTemplate,
    shipmentSearchInput,
    shipmentSearchResult,
    analyticsExportButton,
  } as {
    kpiGrid: HTMLDivElement;
    shipmentsGrid: HTMLDivElement;
    warehousesGrid: HTMLDivElement;
    statsGrid: HTMLDivElement;
    emptyStateTemplate: HTMLTemplateElement;
    shipmentSearchInput: HTMLInputElement;
    shipmentSearchResult: HTMLDivElement;
    analyticsExportButton: HTMLButtonElement;
  };
}

async function loadTrackFlowDataset(): Promise<void> {
  const response = await fetch("./data/trackflow.json");
  if (!response.ok) {
    throw new Error(`Failed to load TrackFlow data: ${response.status}`);
  }

  const dataset = (await response.json()) as TrackFlowDataset;
  shipments = dataset.shipments ?? [];
  warehouses = dataset.warehouses ?? [];
  inventoryStocks = dataset.inventoryStocks ?? [];
}

function formatCurrency(value: number, currency: "MXN" | "EUR"): string {
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

function getFilteredShipments(): Shipment[] {
  if (activeShipmentFilter === "all") {
    return [...shipments];
  }

  return filterShipments(shipments, { statuses: [activeShipmentFilter] });
}

function getFilteredWarehouses(): Warehouse[] {
  if (activeWarehouseFilter === "all") {
    return [...warehouses];
  }

  if (activeWarehouseFilter === "active") {
    return filterWarehouses(warehouses, { activeOnly: true });
  }

  if (activeWarehouseFilter === "madrid") {
    return filterWarehouses(warehouses, { cities: ["Madrid"] });
  }

  return filterWarehouses(warehouses, { cities: ["Cancun"] });
}

function createEmptyState(): HTMLElement {
  const { emptyStateTemplate } = requiredElements();
  return emptyStateTemplate.content.firstElementChild?.cloneNode(true) as HTMLElement;
}

function getStatusBadgeClass(status: ShipmentStatus): string {
  if (status === "delivered") {
    return "bg-green-900/30 text-green-400 border border-green-700/50";
  }

  if (status === "in_transit" || status === "out_for_delivery") {
    return "bg-blue-950/40 text-blue-300 border border-blue-700/50";
  }

  return "bg-red-950/40 text-red-300 border border-red-800/60";
}

function formatShipmentStatus(status: ShipmentStatus): string {
  if (status === "in_transit") {
    return "In Transit";
  }

  if (status === "delivered") {
    return "Delivered";
  }

  return status.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function renderKpis(): void {
  const { kpiGrid } = requiredElements();
  const filteredShipments = getFilteredShipments();
  const weightStats = getShipmentWeightStats(filteredShipments);
  const totalsByStatus = getShipmentTotalsByStatus(filteredShipments);
  const totalShipments = Object.values(totalsByStatus).reduce((sum, count) => sum + count, 0);

  const kpis = [
    {
      title: "Total de Envios",
      value: `${totalShipments}`,
      detail: "Aplicado al filtro actual",
    },
    {
      title: "Carga Total",
      value: `${weightStats.total.toFixed(1)} kg`,
      detail: "Peso acumulado en pantalla",
    },
    {
      title: "Peso Promedio por Envio",
      value: `${weightStats.average.toFixed(1)} kg`,
      detail: `${weightStats.count} envios evaluados`,
    },
  ];

  kpiGrid.innerHTML = kpis
    .map(
      (kpi) => `
      <article class="rounded-xl border border-cyan-900/70 bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950/30 p-4 shadow-lg shadow-black/20">
        <h3 class="text-sm font-semibold uppercase tracking-wide text-cyan-200">${kpi.title}</h3>
        <p class="mt-2 text-3xl font-black text-cyan-300">${kpi.value}</p>
        <p class="mt-1 text-xs text-slate-400">${kpi.detail}</p>
      </article>
    `,
    )
    .join("");
}

function renderShipments(): void {
  const { shipmentsGrid } = requiredElements();
  const filtered = sortByField(getFilteredShipments(), "totalWeightKg", "desc");
  shipmentsGrid.innerHTML = "";

  if (filtered.length === 0) {
    shipmentsGrid.appendChild(createEmptyState());
    return;
  }

  const cards = filtered.map((shipment) => {
    const statusBadgeClass = getStatusBadgeClass(shipment.status);

    return `
      <article class="rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-lg shadow-black/20">
        <div class="mb-3 flex items-center justify-between gap-3">
          <h3 class="text-lg font-bold text-slate-100">${shipment.id}</h3>
          <span class="rounded-full px-3 py-1 text-xs font-semibold ${statusBadgeClass}">${formatShipmentStatus(shipment.status)}</span>
        </div>
        <dl class="space-y-2 text-sm text-slate-300">
          <div class="flex justify-between gap-3"><dt>Ciudad destino</dt><dd class="font-semibold text-slate-100">${shipment.destinationAddress.city}</dd></div>
          <div class="flex justify-between gap-3"><dt>Peso</dt><dd class="font-semibold text-slate-100">${shipment.totalWeightKg} kg</dd></div>
          <div class="flex justify-between gap-3"><dt>Valor</dt><dd class="font-semibold text-slate-100">${formatCurrency(shipment.declaredValue, shipment.currency)}</dd></div>
          <div class="flex justify-between gap-3"><dt>Servicio</dt><dd class="font-semibold text-slate-100">${shipment.serviceLevel}</dd></div>
        </dl>
      </article>
    `;
  });

  shipmentsGrid.innerHTML = cards.join("");
}

function renderWarehouses(): void {
  const { warehousesGrid } = requiredElements();
  const filtered = sortByField(getFilteredWarehouses(), "name", "asc");
  warehousesGrid.innerHTML = "";

  if (filtered.length === 0) {
    warehousesGrid.appendChild(createEmptyState());
    return;
  }

  const cards = filtered.map((warehouse) => {
    const occupancyRatio = warehouse.capacityUnits > 0
      ? (warehouse.currentOccupancyUnits / warehouse.capacityUnits) * 100
      : 0;
    const activeClass = warehouse.isActive ? "text-emerald-300" : "text-rose-300";

    return `
      <article class="rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-lg shadow-black/20">
        <div class="mb-3 flex items-start justify-between gap-3">
          <h3 class="text-lg font-bold text-slate-100">${warehouse.name}</h3>
          <span class="text-xs font-semibold ${activeClass}">${warehouse.isActive ? "Activo" : "Inactivo"}</span>
        </div>
        <dl class="space-y-2 text-sm text-slate-300">
          <div class="flex justify-between gap-3"><dt>Codigo</dt><dd class="font-semibold text-slate-100">${warehouse.code}</dd></div>
          <div class="flex justify-between gap-3"><dt>Ciudad</dt><dd class="font-semibold text-slate-100">${warehouse.address.city}</dd></div>
          <div class="flex justify-between gap-3"><dt>Capacidad</dt><dd class="font-semibold text-slate-100">${warehouse.currentOccupancyUnits}/${warehouse.capacityUnits}</dd></div>
          <div class="flex justify-between gap-3"><dt>Ocupacion</dt><dd class="font-semibold text-slate-100">${occupancyRatio.toFixed(1)}%</dd></div>
        </dl>
      </article>
    `;
  });

  warehousesGrid.innerHTML = cards.join("");
}

function renderStats(): void {
  const { statsGrid } = requiredElements();
  const filteredShipments = getFilteredShipments();
  const filteredWarehouses = getFilteredWarehouses();

  const weightStats = getShipmentWeightStats(filteredShipments);
  const totalsByStatus = getShipmentTotalsByStatus(filteredShipments);
  const occupancyStats = getWarehouseOccupancyStats(filteredWarehouses);
  const inventoryStats = getInventoryGlobalStats(inventoryStocks);

  const stats = [
    {
      title: "Peso Promedio",
      value: `${weightStats.average.toFixed(1)} kg`,
      detail: `Total: ${weightStats.total.toFixed(1)} kg`,
    },
    {
      title: "Envios Entregados",
      value: `${totalsByStatus.delivered}`,
      detail: `En transito: ${totalsByStatus.in_transit}`,
    },
    {
      title: "Ocupacion Promedio",
      value: `${(occupancyStats.average * 100).toFixed(1)}%`,
      detail: `Max: ${((occupancyStats.max ?? 0) * 100).toFixed(1)}%`,
    },
    {
      title: "Inventario Disponible",
      value: `${inventoryStats.totalAvailable}`,
      detail: `Min/Max: ${inventoryStats.minAvailable ?? 0} / ${inventoryStats.maxAvailable ?? 0}`,
    },
  ];

  statsGrid.innerHTML = stats
    .map(
      (stat) => `
      <article class="rounded-xl border border-slate-800 bg-gradient-to-br from-slate-900 to-slate-800 p-4">
        <h3 class="text-sm font-semibold uppercase tracking-wide text-slate-300">${stat.title}</h3>
        <p class="mt-2 text-3xl font-black text-cyan-300">${stat.value}</p>
        <p class="mt-1 text-xs text-slate-400">${stat.detail}</p>
      </article>
    `,
    )
    .join("");
}

function findShipmentById(query: string, source: readonly Shipment[]): {
  shipment: Shipment;
  strategy: "binary" | "linear";
} | null {
  const normalizedQuery = query.trim().toLowerCase();
  if (normalizedQuery.length === 0 || source.length === 0) {
    return null;
  }

  const sorted = sortByField(source, "id", "asc");
  const sortedIds = sorted.map((shipment) => shipment.id.toLowerCase());

  const binaryIndex = binarySearch(sortedIds, normalizedQuery, (left, right) => left.localeCompare(right));
  if (binaryIndex >= 0) {
    return {
      shipment: sorted[binaryIndex],
      strategy: "binary",
    };
  }

  const linearIndex = linearSearch(sortedIds, normalizedQuery, (item, target) => item.includes(target));
  if (linearIndex >= 0) {
    return {
      shipment: sorted[linearIndex],
      strategy: "linear",
    };
  }

  return null;
}

function renderSearchResult(): void {
  const { shipmentSearchResult } = requiredElements();
  const candidateList = getFilteredShipments();
  const found = findShipmentById(shipmentSearchQuery, candidateList);

  if (shipmentSearchQuery.trim().length === 0) {
    shipmentSearchResult.innerHTML = "<p class=\"text-xs text-slate-400\">Escribe un ID de envio para buscar (ejemplo: sh-001).</p>";
    return;
  }

  if (!found) {
    shipmentSearchResult.innerHTML = "<div class=\"rounded-xl border border-slate-700 bg-slate-900/80 px-6 py-8 text-center\"><p class=\"text-sm font-medium text-slate-200\">No se encontraron envios con el ID ingresado. Intenta de nuevo.</p></div>";
    return;
  }

  const { shipment, strategy } = found;
  shipmentSearchResult.innerHTML = `
    <article class="rounded-xl border border-cyan-800 bg-cyan-950/20 p-4">
      <p class="text-xs font-semibold uppercase tracking-wide text-cyan-300">Resultado encontrado (${strategy === "binary" ? "busqueda binaria" : "busqueda lineal"})</p>
      <div class="mt-2 grid gap-2 text-sm text-slate-200 md:grid-cols-2">
        <p><span class="text-slate-400">ID:</span> ${shipment.id}</p>
        <p><span class="text-slate-400">Estado:</span> ${shipment.status}</p>
        <p><span class="text-slate-400">Ciudad:</span> ${shipment.destinationAddress.city}</p>
        <p><span class="text-slate-400">Peso:</span> ${shipment.totalWeightKg} kg</p>
      </div>
    </article>
  `;
}

function setButtonState(activeSelector: string, buttons: NodeListOf<HTMLButtonElement>): void {
  buttons.forEach((button) => {
    const isActive = button.dataset.shipmentFilter === activeSelector || button.dataset.warehouseFilter === activeSelector;
    button.classList.toggle("bg-cyan-600", isActive);
    button.classList.toggle("text-white", isActive);
    button.classList.toggle("border-cyan-500", isActive);
    button.classList.toggle("bg-slate-800", !isActive);
    button.classList.toggle("border-slate-700", !isActive);
  });
}

function validateDatasetForAlerts(): void {
  const validationErrors: string[] = [];

  shipments.forEach((shipment, index) => {
    const shipmentLabel = `shipment[${index}] ${shipment.id}`;

    const dateFields: Array<[string, string | undefined]> = [
      ["requestedPickupAt", shipment.requestedPickupAt],
      ["promisedDeliveryAt", shipment.promisedDeliveryAt],
      ["createdAt", shipment.createdAt],
      ["updatedAt", shipment.updatedAt],
      ["deliveredAt", shipment.deliveredAt],
    ];

    dateFields.forEach(([field, value]) => {
      if (value !== undefined && !isValidISODate(value)) {
        validationErrors.push(`${shipmentLabel}: ${field} no tiene formato ISO valido.`);
      }
    });

    if (!isValidESPostalCode(shipment.destinationAddress.postalCode, shipment.destinationAddress.countryCode)) {
      validationErrors.push(`${shipmentLabel}: codigo postal ES invalido (${shipment.destinationAddress.postalCode}).`);
    }

    if (!isValidPositiveWeightKg(shipment.totalWeightKg)) {
      validationErrors.push(`${shipmentLabel}: peso total debe ser mayor a 0.`);
    }

    if (!isValidPositiveVolumeM3(shipment.totalVolumeM3)) {
      validationErrors.push(`${shipmentLabel}: volumen total debe ser mayor a 0.`);
    }
  });

  warehouses.forEach((warehouse, index) => {
    if (!isValidESPostalCode(warehouse.address.postalCode, warehouse.address.countryCode)) {
      validationErrors.push(`warehouse[${index}] ${warehouse.id}: codigo postal ES invalido (${warehouse.address.postalCode}).`);
    }
  });

  if (validationErrors.length > 0) {
    const preview = validationErrors.slice(0, 5).join("\n");
    const suffix = validationErrors.length > 5
      ? `\n...y ${validationErrors.length - 5} errores adicionales.`
      : "";

    alert(`Se detectaron datos invalidos en TrackFlow:\n${preview}${suffix}`);
    console.warn("TrackFlow validation errors", validationErrors);
  }
}

function buildAnalyticsExport(): {
  generatedAt: string;
  totals: {
    shipmentCount: number;
    shipmentByStatus: ReturnType<typeof getShipmentTotalsByStatus>;
    declaredValueByCurrency: ReturnType<typeof getDeclaredValueTotalsByCurrency>;
    weightKg: number;
    inventoryAvailableUnits: number;
  };
  averages: {
    shipmentWeightKg: number;
    inventoryAvailableUnits: number;
  };
  groupedByCity: Record<string, {
    shipmentCount: number;
    totalWeightKg: number;
    averageWeightKg: number;
    totalDeclaredValue: number;
  }>;
} {
  const filteredShipments = getFilteredShipments();
  const shipmentWeightStats = getShipmentWeightStats(filteredShipments);
  const inventoryStats = getInventoryGlobalStats(inventoryStocks);

  const groupedAccumulator = filteredShipments.reduce<Record<string, {
    shipmentCount: number;
    totalWeightKg: number;
    totalDeclaredValue: number;
  }>>((accumulator, shipment) => {
    const city = shipment.destinationAddress.city;
    const existing = accumulator[city] ?? {
      shipmentCount: 0,
      totalWeightKg: 0,
      totalDeclaredValue: 0,
    };

    accumulator[city] = {
      shipmentCount: existing.shipmentCount + 1,
      totalWeightKg: existing.totalWeightKg + shipment.totalWeightKg,
      totalDeclaredValue: existing.totalDeclaredValue + shipment.declaredValue,
    };

    return accumulator;
  }, {});

  const groupedByCity = Object.entries(groupedAccumulator).reduce<Record<string, {
    shipmentCount: number;
    totalWeightKg: number;
    averageWeightKg: number;
    totalDeclaredValue: number;
  }>>((accumulator, [city, summary]) => {
    accumulator[city] = {
      shipmentCount: summary.shipmentCount,
      totalWeightKg: summary.totalWeightKg,
      averageWeightKg: summary.shipmentCount > 0 ? summary.totalWeightKg / summary.shipmentCount : 0,
      totalDeclaredValue: summary.totalDeclaredValue,
    };

    return accumulator;
  }, {});

  return {
    generatedAt: new Date().toISOString(),
    totals: {
      shipmentCount: filteredShipments.length,
      shipmentByStatus: getShipmentTotalsByStatus(filteredShipments),
      declaredValueByCurrency: getDeclaredValueTotalsByCurrency(filteredShipments),
      weightKg: shipmentWeightStats.total,
      inventoryAvailableUnits: inventoryStats.totalAvailable,
    },
    averages: {
      shipmentWeightKg: shipmentWeightStats.average,
      inventoryAvailableUnits: inventoryStats.averageAvailable,
    },
    groupedByCity,
  };
}

function renderAll(): void {
  renderKpis();
  renderStats();
  renderShipments();
  renderWarehouses();
  renderSearchResult();
  setButtonState(activeShipmentFilter, shipmentButtons);
  setButtonState(activeWarehouseFilter, warehouseButtons);
}

function attachEvents(): void {
  const { shipmentSearchInput, analyticsExportButton } = requiredElements();

  shipmentButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const nextFilter = button.dataset.shipmentFilter as ShipmentFilterKey | undefined;
      if (!nextFilter) {
        return;
      }

      activeShipmentFilter = nextFilter;
      renderAll();
    });
  });

  warehouseButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const nextFilter = button.dataset.warehouseFilter as WarehouseFilterKey | undefined;
      if (!nextFilter) {
        return;
      }

      activeWarehouseFilter = nextFilter;
      renderAll();
    });
  });

  shipmentSearchInput.addEventListener("input", () => {
    shipmentSearchQuery = shipmentSearchInput.value;
    renderSearchResult();
  });

  analyticsExportButton.addEventListener("click", () => {
    const analyticsPayload = buildAnalyticsExport();
    console.log("TrackFlow analytics export:", analyticsPayload);
    console.log(JSON.stringify(analyticsPayload, null, 2));

    const jsonContent = JSON.stringify(analyticsPayload, null, 2);
    const blob = new Blob([jsonContent], { type: "application/json;charset=utf-8" });
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = "trackflow_analytics.json";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(downloadUrl);
  });
}

async function bootstrap(): Promise<void> {
  requiredElements();
  attachEvents();
  await loadTrackFlowDataset();
  validateDatasetForAlerts();
  compareSearchPerformance();
  renderAll();
}

void bootstrap();
