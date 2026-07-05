import type { CompanyBusinessRules, Parcel, Shipment, Warehouse } from "./types/models";
import { filterShipments, filterWarehouses, sortByField, sortByFields } from "./utils/collections";
import { binarySearch, linearSearch } from "./utils/search";
import {
  getDeclaredValueTotalsByCurrency,
  getInventoryGlobalStats,
  getShipmentTotalsByStatus,
  getShipmentWeightStats,
  getWarehouseInventoryExtremes,
  getWarehouseInventoryRows,
  getWarehouseOccupancyStats,
} from "./utils/transformations";
import { validateShipment, validateWarehouse } from "./utils/validations";

const rules: CompanyBusinessRules = {
  shipment: {
    maxWeightKg: 100,
    maxLengthCm: 120,
    maxWidthCm: 100,
    maxHeightCm: 100,
    maxDeclaredValueByCurrency: {
      MXN: 50000,
      EUR: 3000,
    },
    maxDeliveryAttempts: 3,
    maxRouteStopsPerDriver: 30,
    requireProofOfDelivery: true,
    requireSignatureFromValue: 1000,
    allowedServiceLevels: ["same_day", "next_day", "scheduled"],
  },
  warehouse: {
    maxOccupancyRatio: 0.95,
    minReorderPoint: 5,
    requireColdChainZoneForColdProducts: true,
    disallowNegativeStock: true,
  },
  driver: {
    maxDrivingMinutesPerShift: 540,
    maxRoutesPerDay: 2,
    requireActiveLicense: true,
    requireVehicleAssignmentForDispatch: true,
  },
};

const warehouses: Warehouse[] = [
  {
    id: "wh-mx-1",
    code: "MX-CUN-01",
    name: "Cedis Cancun",
    address: {
      streetLine1: "Av. Tulum 101",
      city: "Cancun",
      stateOrProvince: "Quintana Roo",
      postalCode: "77500",
      countryCode: "MX",
    },
    timezone: "America/Cancun",
    capacityUnits: 10000,
    currentOccupancyUnits: 8200,
    isActive: true,
  },
  {
    id: "wh-es-1",
    code: "ES-MAD-01",
    name: "Hub Madrid",
    address: {
      streetLine1: "Calle Alcala 220",
      city: "Madrid",
      stateOrProvince: "Madrid",
      postalCode: "28028",
      countryCode: "ES",
    },
    timezone: "Europe/Madrid",
    capacityUnits: 14000,
    currentOccupancyUnits: 9100,
    isActive: true,
  },
  {
    id: "wh-mx-2",
    code: "MX-GDL-01",
    name: "Nodo Guadalajara",
    address: {
      streetLine1: "Av. Vallarta 500",
      city: "Guadalajara",
      stateOrProvince: "Jalisco",
      postalCode: "44100",
      countryCode: "MX",
    },
    timezone: "America/Mexico_City",
    capacityUnits: 8000,
    currentOccupancyUnits: 3000,
    isActive: false,
  },
];

const shipments: Shipment[] = [
  {
    id: "sh-001",
    customerId: "cust-1",
    originWarehouseId: "wh-mx-1",
    destinationAddress: {
      streetLine1: "Calle 10 #45",
      city: "Cancun",
      stateOrProvince: "Quintana Roo",
      postalCode: "77500",
      countryCode: "MX",
    },
    serviceLevel: "same_day",
    status: "delivered",
    requestedPickupAt: "2026-07-01T10:00:00.000Z",
    promisedDeliveryAt: "2026-07-01T20:00:00.000Z",
    deliveredAt: "2026-07-01T18:30:00.000Z",
    assignedDriverId: "drv-1",
    assignedVehicleId: "veh-1",
    totalWeightKg: 12,
    totalVolumeM3: 0.08,
    declaredValue: 850,
    currency: "MXN",
    deliveryAttemptCount: 1,
    proofOfDeliveryUrl: "https://example.test/pod/sh-001",
    createdAt: "2026-07-01T08:00:00.000Z",
    updatedAt: "2026-07-01T19:00:00.000Z",
  },
  {
    id: "sh-002",
    customerId: "cust-2",
    originWarehouseId: "wh-es-1",
    destinationAddress: {
      streetLine1: "Gran Via 50",
      city: "Madrid",
      stateOrProvince: "Madrid",
      postalCode: "28013",
      countryCode: "ES",
    },
    serviceLevel: "next_day",
    status: "in_transit",
    requestedPickupAt: "2026-07-02T09:00:00.000Z",
    promisedDeliveryAt: "2026-07-03T20:00:00.000Z",
    assignedDriverId: "drv-2",
    assignedVehicleId: "veh-2",
    totalWeightKg: 25,
    totalVolumeM3: 0.14,
    declaredValue: 1200,
    currency: "EUR",
    deliveryAttemptCount: 0,
    createdAt: "2026-07-02T07:50:00.000Z",
    updatedAt: "2026-07-02T12:30:00.000Z",
  },
  {
    id: "sh-003",
    customerId: "cust-3",
    originWarehouseId: "wh-mx-2",
    destinationAddress: {
      streetLine1: "Av. Lopez Mateos 920",
      city: "Guadalajara",
      stateOrProvince: "Jalisco",
      postalCode: "44600",
      countryCode: "MX",
    },
    serviceLevel: "scheduled",
    status: "created",
    requestedPickupAt: "2026-07-05T09:00:00.000Z",
    promisedDeliveryAt: "2026-07-06T18:00:00.000Z",
    totalWeightKg: 8,
    totalVolumeM3: 0.05,
    declaredValue: 400,
    currency: "MXN",
    deliveryAttemptCount: 0,
    createdAt: "2026-07-04T14:00:00.000Z",
    updatedAt: "2026-07-04T14:00:00.000Z",
  },
];

const parcelsForSh1: Parcel[] = [
  {
    id: "pc-001",
    shipmentId: "sh-001",
    trackingCode: "TRK-001",
    dimensions: { lengthCm: 30, widthCm: 20, heightCm: 15 },
    weightKg: 12,
    declaredValue: 850,
    currency: "MXN",
    requiresSignature: false,
    requiresIdCheck: false,
    isFragile: false,
  },
];

const inventoryStocks = [
  {
    warehouseId: "wh-mx-1",
    productId: "sku-1",
    quantityOnHand: 120,
    quantityReserved: 20,
    reorderPoint: 10,
    updatedAt: "2026-07-05T09:00:00.000Z",
  },
  {
    warehouseId: "wh-mx-1",
    productId: "sku-2",
    quantityOnHand: 70,
    quantityReserved: 30,
    reorderPoint: 8,
    updatedAt: "2026-07-05T09:00:00.000Z",
  },
  {
    warehouseId: "wh-es-1",
    productId: "sku-3",
    quantityOnHand: 90,
    quantityReserved: 10,
    reorderPoint: 12,
    updatedAt: "2026-07-05T09:00:00.000Z",
  },
] as const;

const deliveredShipments = filterShipments(shipments, { statuses: ["delivered"] });
console.log("Delivered shipments:", deliveredShipments.map((shipment) => shipment.id));

const warehousesInMadrid = filterWarehouses(warehouses, { cities: ["Madrid"], activeOnly: true });
console.log("Active warehouses in Madrid:", warehousesInMadrid.map((warehouse) => warehouse.code));

const shipmentsByWeightDesc = sortByField(shipments, "totalWeightKg", "desc");
console.log(
  "Shipments sorted by weight desc:",
  shipmentsByWeightDesc.map((shipment) => ({ id: shipment.id, weight: shipment.totalWeightKg })),
);

const warehousesByCountryCity = sortByFields(warehouses, [
  { key: "timezone", direction: "asc" },
  { key: "name", direction: "asc" },
]);
console.log("Warehouses sorted by timezone/name:", warehousesByCountryCity.map((warehouse) => warehouse.code));

const linearFoundIndex = linearSearch(shipments, shipments[1], (left, right) => left.id === right.id);
console.log("Linear search index for sh-002:", linearFoundIndex);

const warehousesSortedByCode = sortByField(warehouses, "code", "asc");
const binaryFoundIndex = binarySearch(
  warehousesSortedByCode,
  { ...warehousesSortedByCode[0], code: "MX-CUN-01" },
  (left, right) => left.code.localeCompare(right.code),
);
console.log("Binary search index for MX-CUN-01:", binaryFoundIndex);

const shipmentWeightStats = getShipmentWeightStats(shipments);
console.log("Shipment weight stats:", shipmentWeightStats);

const totalsByStatus = getShipmentTotalsByStatus(shipments);
console.log("Shipment totals by status:", totalsByStatus);

const declaredValueByCurrency = getDeclaredValueTotalsByCurrency(shipments);
console.log("Declared value by currency:", declaredValueByCurrency);

const inventoryGlobalStats = getInventoryGlobalStats(inventoryStocks);
console.log("Inventory global stats:", inventoryGlobalStats);

const inventoryRows = getWarehouseInventoryRows(inventoryStocks);
console.log("Inventory rows by warehouse:", inventoryRows);

const inventoryExtremes = getWarehouseInventoryExtremes(inventoryStocks);
console.log("Inventory extremes:", inventoryExtremes);

const occupancyStats = getWarehouseOccupancyStats(warehouses);
console.log("Warehouse occupancy stats:", occupancyStats);

const shipmentValidation = validateShipment(shipments[0], rules, parcelsForSh1);
console.log("Validation for sh-001:", shipmentValidation);

const warehouseValidation = validateWarehouse(warehouses[0], rules);
console.log("Validation for warehouse wh-mx-1:", warehouseValidation);
