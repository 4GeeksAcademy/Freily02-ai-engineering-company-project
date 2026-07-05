import type {
  CountryCode,
  Driver,
  DriverStatus,
  Incident,
  IncidentSeverity,
  InventoryStock,
  Route,
  Shipment,
  ShipmentStatus,
  Warehouse,
} from "../types/models";

export type SortDirection = "asc" | "desc";

type ComparableValue = string | number | boolean | Date | null | undefined;

export interface SortField<T> {
  key: keyof T;
  direction?: SortDirection;
  transform?: (value: T[keyof T]) => ComparableValue;
}

export type Predicate<T> = (item: T) => boolean;

function toTimestamp(value: string | undefined): number | undefined {
  if (!value) {
    return undefined;
  }

  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? undefined : timestamp;
}

function matchesTextCriteria(value: string, criteria: readonly string[]): boolean {
  if (criteria.length === 0) {
    return true;
  }

  const normalizedValue = value.trim().toLowerCase();
  return criteria.some((candidate) => candidate.trim().toLowerCase() === normalizedValue);
}

function compareComparable(a: ComparableValue, b: ComparableValue): number {
  if (a === b) {
    return 0;
  }

  if (a === undefined || a === null) {
    return 1;
  }

  if (b === undefined || b === null) {
    return -1;
  }

  const normalizedA = a instanceof Date ? a.getTime() : a;
  const normalizedB = b instanceof Date ? b.getTime() : b;

  if (typeof normalizedA === "string" && typeof normalizedB === "string") {
    return normalizedA.localeCompare(normalizedB);
  }

  if (normalizedA < normalizedB) {
    return -1;
  }

  return 1;
}

export function filterByCriteria<T>(items: readonly T[], predicates: readonly Predicate<T>[]): T[] {
  if (items.length === 0) {
    return [];
  }

  if (predicates.length === 0) {
    return [...items];
  }

  return items.filter((item) => predicates.every((predicate) => predicate(item)));
}

export function sortByField<T>(
  items: readonly T[],
  key: keyof T,
  direction: SortDirection = "asc",
  transform?: (value: T[keyof T]) => ComparableValue,
): T[] {
  if (items.length === 0) {
    return [];
  }

  return sortByFields(items, [{ key, direction, transform }]);
}

export function sortByFields<T>(items: readonly T[], fields: readonly SortField<T>[]): T[] {
  if (items.length === 0) {
    return [];
  }

  if (fields.length === 0) {
    return [...items];
  }

  return [...items]
    .map((item, index) => ({ item, index }))
    .sort((left, right) => {
      for (const field of fields) {
        const direction = field.direction ?? "asc";
        const rawLeft = left.item[field.key];
        const rawRight = right.item[field.key];
        const valueLeft = field.transform ? field.transform(rawLeft) : (rawLeft as ComparableValue);
        const valueRight = field.transform ? field.transform(rawRight) : (rawRight as ComparableValue);

        const compared = compareComparable(valueLeft, valueRight);
        if (compared !== 0) {
          return direction === "asc" ? compared : -compared;
        }
      }

      return left.index - right.index;
    })
    .map((entry) => entry.item);
}

export interface ShipmentFilterCriteria {
  statuses?: readonly ShipmentStatus[];
  originWarehouseIds?: readonly string[];
  customerIds?: readonly string[];
  destinationCountryCodes?: readonly CountryCode[];
  destinationCities?: readonly string[];
  destinationStates?: readonly string[];
  minWeightKg?: number;
  maxWeightKg?: number;
  minDeclaredValue?: number;
  maxDeclaredValue?: number;
  createdFrom?: string;
  createdTo?: string;
  promisedFrom?: string;
  promisedTo?: string;
  onlyUnassigned?: boolean;
  onlyLate?: boolean;
  now?: string;
}

export function filterShipments(
  shipments: readonly Shipment[],
  criteria: ShipmentFilterCriteria = {},
): Shipment[] {
  if (shipments.length === 0) {
    return [];
  }

  const createdFromTs = toTimestamp(criteria.createdFrom);
  const createdToTs = toTimestamp(criteria.createdTo);
  const promisedFromTs = toTimestamp(criteria.promisedFrom);
  const promisedToTs = toTimestamp(criteria.promisedTo);
  const nowTs = toTimestamp(criteria.now ?? new Date().toISOString());

  return shipments.filter((shipment) => {
    if (criteria.statuses && criteria.statuses.length > 0 && !criteria.statuses.includes(shipment.status)) {
      return false;
    }

    if (
      criteria.originWarehouseIds &&
      criteria.originWarehouseIds.length > 0 &&
      !criteria.originWarehouseIds.includes(shipment.originWarehouseId)
    ) {
      return false;
    }

    if (criteria.customerIds && criteria.customerIds.length > 0 && !criteria.customerIds.includes(shipment.customerId)) {
      return false;
    }

    if (
      criteria.destinationCountryCodes &&
      criteria.destinationCountryCodes.length > 0 &&
      !criteria.destinationCountryCodes.includes(shipment.destinationAddress.countryCode)
    ) {
      return false;
    }

    if (
      criteria.destinationCities &&
      criteria.destinationCities.length > 0 &&
      !matchesTextCriteria(shipment.destinationAddress.city, criteria.destinationCities)
    ) {
      return false;
    }

    if (
      criteria.destinationStates &&
      criteria.destinationStates.length > 0 &&
      !matchesTextCriteria(shipment.destinationAddress.stateOrProvince, criteria.destinationStates)
    ) {
      return false;
    }

    if (criteria.minWeightKg !== undefined && shipment.totalWeightKg < criteria.minWeightKg) {
      return false;
    }

    if (criteria.maxWeightKg !== undefined && shipment.totalWeightKg > criteria.maxWeightKg) {
      return false;
    }

    if (criteria.minDeclaredValue !== undefined && shipment.declaredValue < criteria.minDeclaredValue) {
      return false;
    }

    if (criteria.maxDeclaredValue !== undefined && shipment.declaredValue > criteria.maxDeclaredValue) {
      return false;
    }

    const createdAtTs = toTimestamp(shipment.createdAt);
    if (createdFromTs !== undefined && (createdAtTs === undefined || createdAtTs < createdFromTs)) {
      return false;
    }

    if (createdToTs !== undefined && (createdAtTs === undefined || createdAtTs > createdToTs)) {
      return false;
    }

    const promisedAtTs = toTimestamp(shipment.promisedDeliveryAt);
    if (promisedFromTs !== undefined && (promisedAtTs === undefined || promisedAtTs < promisedFromTs)) {
      return false;
    }

    if (promisedToTs !== undefined && (promisedAtTs === undefined || promisedAtTs > promisedToTs)) {
      return false;
    }

    if (criteria.onlyUnassigned === true && shipment.assignedDriverId !== undefined) {
      return false;
    }

    if (
      criteria.onlyLate === true &&
      !(promisedAtTs !== undefined && nowTs !== undefined && promisedAtTs < nowTs && shipment.status !== "delivered")
    ) {
      return false;
    }

    return true;
  });
}

export interface DriverFilterCriteria {
  statuses?: readonly DriverStatus[];
  warehouseIds?: readonly string[];
  hiredFrom?: string;
  hiredTo?: string;
  hasDefaultVehicle?: boolean;
}

export function filterDrivers(drivers: readonly Driver[], criteria: DriverFilterCriteria = {}): Driver[] {
  if (drivers.length === 0) {
    return [];
  }

  const hiredFromTs = toTimestamp(criteria.hiredFrom);
  const hiredToTs = toTimestamp(criteria.hiredTo);

  return drivers.filter((driver) => {
    if (criteria.statuses && criteria.statuses.length > 0 && !criteria.statuses.includes(driver.status)) {
      return false;
    }

    if (criteria.warehouseIds && criteria.warehouseIds.length > 0 && !criteria.warehouseIds.includes(driver.homeWarehouseId)) {
      return false;
    }

    const hiredAtTs = toTimestamp(driver.hiredAt);
    if (hiredFromTs !== undefined && (hiredAtTs === undefined || hiredAtTs < hiredFromTs)) {
      return false;
    }

    if (hiredToTs !== undefined && (hiredAtTs === undefined || hiredAtTs > hiredToTs)) {
      return false;
    }

    if (criteria.hasDefaultVehicle === true && driver.defaultVehicleId === undefined) {
      return false;
    }

    if (criteria.hasDefaultVehicle === false && driver.defaultVehicleId !== undefined) {
      return false;
    }

    return true;
  });
}

export interface WarehouseFilterCriteria {
  countryCodes?: readonly CountryCode[];
  cities?: readonly string[];
  statesOrProvinces?: readonly string[];
  activeOnly?: boolean;
  minCapacityUnits?: number;
  maxOccupancyRatio?: number;
}

export function filterWarehouses(
  warehouses: readonly Warehouse[],
  criteria: WarehouseFilterCriteria = {},
): Warehouse[] {
  if (warehouses.length === 0) {
    return [];
  }

  return warehouses.filter((warehouse) => {
    if (
      criteria.countryCodes &&
      criteria.countryCodes.length > 0 &&
      !criteria.countryCodes.includes(warehouse.address.countryCode)
    ) {
      return false;
    }

    if (
      criteria.cities &&
      criteria.cities.length > 0 &&
      !matchesTextCriteria(warehouse.address.city, criteria.cities)
    ) {
      return false;
    }

    if (
      criteria.statesOrProvinces &&
      criteria.statesOrProvinces.length > 0 &&
      !matchesTextCriteria(warehouse.address.stateOrProvince, criteria.statesOrProvinces)
    ) {
      return false;
    }

    if (criteria.activeOnly === true && !warehouse.isActive) {
      return false;
    }

    if (criteria.minCapacityUnits !== undefined && warehouse.capacityUnits < criteria.minCapacityUnits) {
      return false;
    }

    if (criteria.maxOccupancyRatio !== undefined) {
      if (warehouse.capacityUnits <= 0) {
        return false;
      }

      const occupancyRatio = warehouse.currentOccupancyUnits / warehouse.capacityUnits;
      if (occupancyRatio > criteria.maxOccupancyRatio) {
        return false;
      }
    }

    return true;
  });
}

export interface IncidentFilterCriteria {
  severities?: readonly IncidentSeverity[];
  categories?: readonly Incident["category"][];
  onlyOpen?: boolean;
  openedFrom?: string;
  openedTo?: string;
  shipmentIds?: readonly string[];
  routeIds?: readonly string[];
  driverIds?: readonly string[];
  warehouseIds?: readonly string[];
}

export function filterIncidents(
  incidents: readonly Incident[],
  criteria: IncidentFilterCriteria = {},
): Incident[] {
  if (incidents.length === 0) {
    return [];
  }

  const openedFromTs = toTimestamp(criteria.openedFrom);
  const openedToTs = toTimestamp(criteria.openedTo);

  return incidents.filter((incident) => {
    if (criteria.severities && criteria.severities.length > 0 && !criteria.severities.includes(incident.severity)) {
      return false;
    }

    if (criteria.categories && criteria.categories.length > 0 && !criteria.categories.includes(incident.category)) {
      return false;
    }

    if (criteria.onlyOpen === true && incident.resolvedAt !== undefined) {
      return false;
    }

    const openedAtTs = toTimestamp(incident.openedAt);
    if (openedFromTs !== undefined && (openedAtTs === undefined || openedAtTs < openedFromTs)) {
      return false;
    }

    if (openedToTs !== undefined && (openedAtTs === undefined || openedAtTs > openedToTs)) {
      return false;
    }

    if (criteria.shipmentIds && criteria.shipmentIds.length > 0) {
      if (incident.shipmentId === undefined || !criteria.shipmentIds.includes(incident.shipmentId)) {
        return false;
      }
    }

    if (criteria.routeIds && criteria.routeIds.length > 0) {
      if (incident.routeId === undefined || !criteria.routeIds.includes(incident.routeId)) {
        return false;
      }
    }

    if (criteria.driverIds && criteria.driverIds.length > 0) {
      if (incident.driverId === undefined || !criteria.driverIds.includes(incident.driverId)) {
        return false;
      }
    }

    if (criteria.warehouseIds && criteria.warehouseIds.length > 0) {
      if (incident.warehouseId === undefined || !criteria.warehouseIds.includes(incident.warehouseId)) {
        return false;
      }
    }

    return true;
  });
}

export interface RouteFilterCriteria {
  statuses?: readonly Route["status"][];
  warehouseIds?: readonly string[];
  driverIds?: readonly string[];
  vehicleIds?: readonly string[];
  dateFrom?: string;
  dateTo?: string;
}

export function filterRoutes(routes: readonly Route[], criteria: RouteFilterCriteria = {}): Route[] {
  if (routes.length === 0) {
    return [];
  }

  const dateFromTs = toTimestamp(criteria.dateFrom);
  const dateToTs = toTimestamp(criteria.dateTo);

  return routes.filter((route) => {
    if (criteria.statuses && criteria.statuses.length > 0 && !criteria.statuses.includes(route.status)) {
      return false;
    }

    if (criteria.warehouseIds && criteria.warehouseIds.length > 0 && !criteria.warehouseIds.includes(route.warehouseId)) {
      return false;
    }

    if (criteria.driverIds && criteria.driverIds.length > 0 && !criteria.driverIds.includes(route.driverId)) {
      return false;
    }

    if (criteria.vehicleIds && criteria.vehicleIds.length > 0 && !criteria.vehicleIds.includes(route.vehicleId)) {
      return false;
    }

    const routeDateTs = toTimestamp(route.date);
    if (dateFromTs !== undefined && (routeDateTs === undefined || routeDateTs < dateFromTs)) {
      return false;
    }

    if (dateToTs !== undefined && (routeDateTs === undefined || routeDateTs > dateToTs)) {
      return false;
    }

    return true;
  });
}

export interface InventoryStockFilterCriteria {
  warehouseIds?: readonly string[];
  productIds?: readonly string[];
  belowReorderPoint?: boolean;
  belowAvailableQuantity?: number;
}

export function filterInventoryStocks(
  stocks: readonly InventoryStock[],
  criteria: InventoryStockFilterCriteria = {},
): InventoryStock[] {
  if (stocks.length === 0) {
    return [];
  }

  return stocks.filter((stock) => {
    if (criteria.warehouseIds && criteria.warehouseIds.length > 0 && !criteria.warehouseIds.includes(stock.warehouseId)) {
      return false;
    }

    if (criteria.productIds && criteria.productIds.length > 0 && !criteria.productIds.includes(stock.productId)) {
      return false;
    }

    const availableQuantity = stock.quantityOnHand - stock.quantityReserved;

    if (criteria.belowReorderPoint === true && availableQuantity >= stock.reorderPoint) {
      return false;
    }

    if (
      criteria.belowAvailableQuantity !== undefined &&
      availableQuantity >= criteria.belowAvailableQuantity
    ) {
      return false;
    }

    return true;
  });
}
