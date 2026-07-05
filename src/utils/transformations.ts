import type {
  CurrencyCode,
  InventoryStock,
  Shipment,
  ShipmentStatus,
  UUID,
  Warehouse,
} from "../types/models";

export interface NumericStats {
  count: number;
  total: number;
  average: number;
  min: number | null;
  max: number | null;
}

export interface ShipmentWeightStats extends NumericStats {
  statusesIncluded: ShipmentStatus[];
}

export interface InventoryGlobalStats {
  itemCount: number;
  totalOnHand: number;
  totalReserved: number;
  totalAvailable: number;
  averageAvailable: number;
  minAvailable: number | null;
  maxAvailable: number | null;
}

export interface WarehouseInventoryRow {
  warehouseId: UUID;
  totalOnHand: number;
  totalReserved: number;
  totalAvailable: number;
  skuCount: number;
}

export interface WarehouseInventoryExtremes {
  maxAvailable: WarehouseInventoryRow | null;
  minAvailable: WarehouseInventoryRow | null;
}

export interface WarehouseOccupancyRow {
  warehouseId: UUID;
  occupancyRatio: number;
  currentOccupancyUnits: number;
  capacityUnits: number;
}

function safeAverage(total: number, count: number): number {
  if (count === 0) {
    return 0;
  }

  return total / count;
}

export function getDeliveredShipments(shipments: readonly Shipment[]): Shipment[] {
  return shipments.filter((shipment) => shipment.status === "delivered");
}

export function getShipmentWeightStats(
  shipments: readonly Shipment[],
  statuses?: readonly ShipmentStatus[],
): ShipmentWeightStats {
  const filteredShipments = statuses && statuses.length > 0
    ? shipments.filter((shipment) => statuses.includes(shipment.status))
    : [...shipments];

  const weights = filteredShipments.map((shipment) => shipment.totalWeightKg);

  const aggregated = weights.reduce(
    (accumulator, currentWeight) => {
      const min = accumulator.min === null ? currentWeight : Math.min(accumulator.min, currentWeight);
      const max = accumulator.max === null ? currentWeight : Math.max(accumulator.max, currentWeight);

      return {
        count: accumulator.count + 1,
        total: accumulator.total + currentWeight,
        min,
        max,
      };
    },
    {
      count: 0,
      total: 0,
      min: null as number | null,
      max: null as number | null,
    },
  );

  return {
    ...aggregated,
    average: safeAverage(aggregated.total, aggregated.count),
    statusesIncluded: statuses && statuses.length > 0 ? [...statuses] : [],
  };
}

export function getShipmentTotalsByStatus(
  shipments: readonly Shipment[],
): Record<ShipmentStatus, number> {
  const base: Record<ShipmentStatus, number> = {
    created: 0,
    ready_for_pickup: 0,
    in_transit: 0,
    out_for_delivery: 0,
    delivered: 0,
    failed_attempt: 0,
    returned: 0,
    cancelled: 0,
  };

  return shipments.reduce((accumulator, shipment) => {
    accumulator[shipment.status] += 1;
    return accumulator;
  }, { ...base });
}

export function getDeclaredValueTotalsByCurrency(
  shipments: readonly Shipment[],
): Record<CurrencyCode, number> {
  const base: Record<CurrencyCode, number> = {
    MXN: 0,
    EUR: 0,
  };

  return shipments.reduce((accumulator, shipment) => {
    accumulator[shipment.currency] += shipment.declaredValue;
    return accumulator;
  }, { ...base });
}

export function getInventoryGlobalStats(stocks: readonly InventoryStock[]): InventoryGlobalStats {
  const availableUnits = stocks.map((stock) => stock.quantityOnHand - stock.quantityReserved);

  const summary = stocks.reduce(
    (accumulator, stock, index) => {
      const available = availableUnits[index];
      const minAvailable = accumulator.minAvailable === null
        ? available
        : Math.min(accumulator.minAvailable, available);
      const maxAvailable = accumulator.maxAvailable === null
        ? available
        : Math.max(accumulator.maxAvailable, available);

      return {
        itemCount: accumulator.itemCount + 1,
        totalOnHand: accumulator.totalOnHand + stock.quantityOnHand,
        totalReserved: accumulator.totalReserved + stock.quantityReserved,
        totalAvailable: accumulator.totalAvailable + available,
        minAvailable,
        maxAvailable,
      };
    },
    {
      itemCount: 0,
      totalOnHand: 0,
      totalReserved: 0,
      totalAvailable: 0,
      minAvailable: null as number | null,
      maxAvailable: null as number | null,
    },
  );

  return {
    ...summary,
    averageAvailable: safeAverage(summary.totalAvailable, summary.itemCount),
  };
}

export function getWarehouseInventoryRows(stocks: readonly InventoryStock[]): WarehouseInventoryRow[] {
  const grouped = stocks.reduce<Record<UUID, WarehouseInventoryRow>>((accumulator, stock) => {
    const available = stock.quantityOnHand - stock.quantityReserved;
    const existing = accumulator[stock.warehouseId];

    if (existing) {
      accumulator[stock.warehouseId] = {
        ...existing,
        totalOnHand: existing.totalOnHand + stock.quantityOnHand,
        totalReserved: existing.totalReserved + stock.quantityReserved,
        totalAvailable: existing.totalAvailable + available,
        skuCount: existing.skuCount + 1,
      };

      return accumulator;
    }

    accumulator[stock.warehouseId] = {
      warehouseId: stock.warehouseId,
      totalOnHand: stock.quantityOnHand,
      totalReserved: stock.quantityReserved,
      totalAvailable: available,
      skuCount: 1,
    };

    return accumulator;
  }, {});

  return Object.values(grouped);
}

export function getWarehouseInventoryExtremes(
  stocks: readonly InventoryStock[],
): WarehouseInventoryExtremes {
  const rows = getWarehouseInventoryRows(stocks);

  if (rows.length === 0) {
    return {
      maxAvailable: null,
      minAvailable: null,
    };
  }

  return rows.reduce<WarehouseInventoryExtremes>(
    (accumulator, row) => {
      const maxAvailable = accumulator.maxAvailable === null || row.totalAvailable > accumulator.maxAvailable.totalAvailable
        ? row
        : accumulator.maxAvailable;
      const minAvailable = accumulator.minAvailable === null || row.totalAvailable < accumulator.minAvailable.totalAvailable
        ? row
        : accumulator.minAvailable;

      return {
        maxAvailable,
        minAvailable,
      };
    },
    {
      maxAvailable: null,
      minAvailable: null,
    },
  );
}

export function getWarehouseOccupancyRows(
  warehouses: readonly Warehouse[],
): WarehouseOccupancyRow[] {
  return warehouses.map((warehouse) => ({
    warehouseId: warehouse.id,
    occupancyRatio: warehouse.capacityUnits > 0
      ? warehouse.currentOccupancyUnits / warehouse.capacityUnits
      : 0,
    currentOccupancyUnits: warehouse.currentOccupancyUnits,
    capacityUnits: warehouse.capacityUnits,
  }));
}

export function getWarehouseOccupancyStats(warehouses: readonly Warehouse[]): NumericStats {
  const occupancyRows = getWarehouseOccupancyRows(warehouses);
  const ratios = occupancyRows.map((row) => row.occupancyRatio);

  const summary = ratios.reduce(
    (accumulator, ratio) => {
      const min = accumulator.min === null ? ratio : Math.min(accumulator.min, ratio);
      const max = accumulator.max === null ? ratio : Math.max(accumulator.max, ratio);

      return {
        count: accumulator.count + 1,
        total: accumulator.total + ratio,
        min,
        max,
      };
    },
    {
      count: 0,
      total: 0,
      min: null as number | null,
      max: null as number | null,
    },
  );

  return {
    ...summary,
    average: safeAverage(summary.total, summary.count),
  };
}
