import type {
  CompanyBusinessRules,
  Driver,
  InventoryStock,
  Parcel,
  Route,
  Shipment,
  Warehouse,
} from "../types/models";

export type ValidationCode =
  | "REQUIRED"
  | "INVALID_FORMAT"
  | "INVALID_RANGE"
  | "DATE_COHERENCE"
  | "BUSINESS_RULE"
  | "RELATIONSHIP";

export interface ValidationError {
  field: string;
  code: ValidationCode;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

function addError(
  errors: ValidationError[],
  field: string,
  code: ValidationCode,
  message: string,
): void {
  errors.push({ field, code, message });
}

function isBlank(value: string | undefined | null): boolean {
  return value === undefined || value === null || value.trim().length === 0;
}

function toTimestamp(date: string | undefined): number | undefined {
  if (!date) {
    return undefined;
  }

  const timestamp = Date.parse(date);
  return Number.isNaN(timestamp) ? undefined : timestamp;
}

function isFiniteNumber(value: number): boolean {
  return Number.isFinite(value);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function buildResult(errors: ValidationError[]): ValidationResult {
  return {
    valid: errors.length === 0,
    errors,
  };
}

export function isValidISODate(value: string): boolean {
  if (isBlank(value)) {
    return false;
  }

  const isoRegex = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;
  if (!isoRegex.test(value)) {
    return false;
  }

  const timestamp = Date.parse(value);
  return !Number.isNaN(timestamp);
}

export function isValidESPostalCode(postalCode: string, countryCode: "MX" | "ES"): boolean {
  if (countryCode !== "ES") {
    return true;
  }

  return /^\d{5}$/.test(postalCode.trim());
}

export function isValidPositiveWeightKg(weightKg: number): boolean {
  return isFiniteNumber(weightKg) && weightKg > 0;
}

export function isValidPositiveVolumeM3(volumeM3: number): boolean {
  return isFiniteNumber(volumeM3) && volumeM3 > 0;
}

export function validateShipment(
  shipment: Shipment,
  rules: CompanyBusinessRules,
  parcels: readonly Parcel[] = [],
): ValidationResult {
  const errors: ValidationError[] = [];

  if (isBlank(shipment.id)) {
    addError(errors, "id", "REQUIRED", "Shipment id is required.");
  }

  if (isBlank(shipment.customerId)) {
    addError(errors, "customerId", "REQUIRED", "Customer id is required.");
  }

  if (isBlank(shipment.originWarehouseId)) {
    addError(errors, "originWarehouseId", "REQUIRED", "Origin warehouse id is required.");
  }

  if (isBlank(shipment.destinationAddress.streetLine1)) {
    addError(errors, "destinationAddress.streetLine1", "REQUIRED", "Destination street is required.");
  }

  if (!rules.shipment.allowedServiceLevels.includes(shipment.serviceLevel)) {
    addError(
      errors,
      "serviceLevel",
      "BUSINESS_RULE",
      "Service level is not allowed by business rules.",
    );
  }

  if (!isFiniteNumber(shipment.totalWeightKg) || shipment.totalWeightKg <= 0) {
    addError(errors, "totalWeightKg", "INVALID_RANGE", "Total weight must be greater than 0.");
  }

  if (shipment.totalWeightKg > rules.shipment.maxWeightKg) {
    addError(errors, "totalWeightKg", "BUSINESS_RULE", "Total weight exceeds max allowed weight.");
  }

  if (!isFiniteNumber(shipment.totalVolumeM3) || shipment.totalVolumeM3 <= 0) {
    addError(errors, "totalVolumeM3", "INVALID_RANGE", "Total volume must be greater than 0.");
  }

  if (!isFiniteNumber(shipment.declaredValue) || shipment.declaredValue < 0) {
    addError(errors, "declaredValue", "INVALID_RANGE", "Declared value must be 0 or greater.");
  }

  const maxValueForCurrency = rules.shipment.maxDeclaredValueByCurrency[shipment.currency];
  if (shipment.declaredValue > maxValueForCurrency) {
    addError(
      errors,
      "declaredValue",
      "BUSINESS_RULE",
      "Declared value exceeds max allowed for shipment currency.",
    );
  }

  if (
    !Number.isInteger(shipment.deliveryAttemptCount) ||
    shipment.deliveryAttemptCount < 0 ||
    shipment.deliveryAttemptCount > rules.shipment.maxDeliveryAttempts
  ) {
    addError(
      errors,
      "deliveryAttemptCount",
      "BUSINESS_RULE",
      "Delivery attempts must be an integer within configured limits.",
    );
  }

  const requestedPickupTs = toTimestamp(shipment.requestedPickupAt);
  const promisedDeliveryTs = toTimestamp(shipment.promisedDeliveryAt);
  const createdAtTs = toTimestamp(shipment.createdAt);
  const updatedAtTs = toTimestamp(shipment.updatedAt);
  const deliveredAtTs = toTimestamp(shipment.deliveredAt);

  if (requestedPickupTs === undefined) {
    addError(errors, "requestedPickupAt", "INVALID_FORMAT", "Requested pickup date is invalid.");
  }

  if (promisedDeliveryTs === undefined) {
    addError(errors, "promisedDeliveryAt", "INVALID_FORMAT", "Promised delivery date is invalid.");
  }

  if (createdAtTs === undefined) {
    addError(errors, "createdAt", "INVALID_FORMAT", "Created date is invalid.");
  }

  if (updatedAtTs === undefined) {
    addError(errors, "updatedAt", "INVALID_FORMAT", "Updated date is invalid.");
  }

  if (requestedPickupTs !== undefined && promisedDeliveryTs !== undefined && requestedPickupTs > promisedDeliveryTs) {
    addError(
      errors,
      "promisedDeliveryAt",
      "DATE_COHERENCE",
      "Promised delivery must be after or equal to pickup time.",
    );
  }

  if (createdAtTs !== undefined && updatedAtTs !== undefined && createdAtTs > updatedAtTs) {
    addError(errors, "updatedAt", "DATE_COHERENCE", "Updated date must be after created date.");
  }

  if (shipment.status === "delivered" && deliveredAtTs === undefined) {
    addError(errors, "deliveredAt", "REQUIRED", "Delivered shipments require deliveredAt.");
  }

  if (shipment.status !== "delivered" && shipment.deliveredAt !== undefined && deliveredAtTs === undefined) {
    addError(errors, "deliveredAt", "INVALID_FORMAT", "DeliveredAt date is invalid.");
  }

  if (
    deliveredAtTs !== undefined &&
    requestedPickupTs !== undefined &&
    deliveredAtTs < requestedPickupTs
  ) {
    addError(errors, "deliveredAt", "DATE_COHERENCE", "Delivered date cannot be before pickup date.");
  }

  if (rules.shipment.requireProofOfDelivery && shipment.status === "delivered" && isBlank(shipment.proofOfDeliveryUrl)) {
    addError(
      errors,
      "proofOfDeliveryUrl",
      "BUSINESS_RULE",
      "Delivered shipments require proof of delivery.",
    );
  }

  if (shipment.status === "cancelled" && isBlank(shipment.cancellationReason)) {
    addError(errors, "cancellationReason", "BUSINESS_RULE", "Cancelled shipments require a cancellation reason.");
  }

  if ((shipment.assignedDriverId && !shipment.assignedVehicleId) || (!shipment.assignedDriverId && shipment.assignedVehicleId)) {
    addError(
      errors,
      "assignedDriverId",
      "RELATIONSHIP",
      "Driver and vehicle assignment must be provided together.",
    );
  }

  if (parcels.length > 0) {
    for (let index = 0; index < parcels.length; index += 1) {
      const parcel = parcels[index];

      if (parcel.shipmentId !== shipment.id) {
        addError(
          errors,
          `parcels[${index}].shipmentId`,
          "RELATIONSHIP",
          "Parcel shipmentId does not match shipment id.",
        );
      }

      if (parcel.dimensions.lengthCm > rules.shipment.maxLengthCm) {
        addError(
          errors,
          `parcels[${index}].dimensions.lengthCm`,
          "BUSINESS_RULE",
          "Parcel length exceeds max allowed.",
        );
      }

      if (parcel.dimensions.widthCm > rules.shipment.maxWidthCm) {
        addError(
          errors,
          `parcels[${index}].dimensions.widthCm`,
          "BUSINESS_RULE",
          "Parcel width exceeds max allowed.",
        );
      }

      if (parcel.dimensions.heightCm > rules.shipment.maxHeightCm) {
        addError(
          errors,
          `parcels[${index}].dimensions.heightCm`,
          "BUSINESS_RULE",
          "Parcel height exceeds max allowed.",
        );
      }

      if (
        shipment.declaredValue >= rules.shipment.requireSignatureFromValue &&
        !parcel.requiresSignature
      ) {
        addError(
          errors,
          `parcels[${index}].requiresSignature`,
          "BUSINESS_RULE",
          "Parcels in high-value shipments require signature.",
        );
      }
    }
  }

  return buildResult(errors);
}

export function isShipmentValid(
  shipment: Shipment,
  rules: CompanyBusinessRules,
  parcels: readonly Parcel[] = [],
): boolean {
  return validateShipment(shipment, rules, parcels).valid;
}

export function validateWarehouse(warehouse: Warehouse, rules: CompanyBusinessRules): ValidationResult {
  const errors: ValidationError[] = [];

  if (isBlank(warehouse.id)) {
    addError(errors, "id", "REQUIRED", "Warehouse id is required.");
  }

  if (isBlank(warehouse.code)) {
    addError(errors, "code", "REQUIRED", "Warehouse code is required.");
  }

  if (isBlank(warehouse.name)) {
    addError(errors, "name", "REQUIRED", "Warehouse name is required.");
  }

  if (isBlank(warehouse.address.streetLine1)) {
    addError(errors, "address.streetLine1", "REQUIRED", "Warehouse address is required.");
  }

  if (isBlank(warehouse.timezone)) {
    addError(errors, "timezone", "REQUIRED", "Warehouse timezone is required.");
  }

  if (!isFiniteNumber(warehouse.capacityUnits) || warehouse.capacityUnits <= 0) {
    addError(errors, "capacityUnits", "INVALID_RANGE", "Warehouse capacity must be greater than 0.");
  }

  if (!isFiniteNumber(warehouse.currentOccupancyUnits) || warehouse.currentOccupancyUnits < 0) {
    addError(
      errors,
      "currentOccupancyUnits",
      "INVALID_RANGE",
      "Current occupancy must be 0 or greater.",
    );
  }

  if (warehouse.currentOccupancyUnits > warehouse.capacityUnits) {
    addError(
      errors,
      "currentOccupancyUnits",
      "BUSINESS_RULE",
      "Current occupancy cannot exceed capacity.",
    );
  }

  if (warehouse.capacityUnits > 0) {
    const occupancyRatio = warehouse.currentOccupancyUnits / warehouse.capacityUnits;
    if (occupancyRatio > rules.warehouse.maxOccupancyRatio) {
      addError(
        errors,
        "currentOccupancyUnits",
        "BUSINESS_RULE",
        "Occupancy ratio exceeds configured maximum.",
      );
    }
  }

  return buildResult(errors);
}

export function isWarehouseValid(warehouse: Warehouse, rules: CompanyBusinessRules): boolean {
  return validateWarehouse(warehouse, rules).valid;
}

export function validateDriver(driver: Driver, rules: CompanyBusinessRules): ValidationResult {
  const errors: ValidationError[] = [];

  if (isBlank(driver.id)) {
    addError(errors, "id", "REQUIRED", "Driver id is required.");
  }

  if (isBlank(driver.firstName)) {
    addError(errors, "firstName", "REQUIRED", "First name is required.");
  }

  if (isBlank(driver.lastName)) {
    addError(errors, "lastName", "REQUIRED", "Last name is required.");
  }

  if (isBlank(driver.email) || !isValidEmail(driver.email)) {
    addError(errors, "email", "INVALID_FORMAT", "Driver email is invalid.");
  }

  if (isBlank(driver.licenseNumber) && rules.driver.requireActiveLicense) {
    addError(errors, "licenseNumber", "BUSINESS_RULE", "Driver license number is required.");
  }

  if (isBlank(driver.homeWarehouseId)) {
    addError(errors, "homeWarehouseId", "REQUIRED", "Home warehouse id is required.");
  }

  const hiredAtTs = toTimestamp(driver.hiredAt);
  if (hiredAtTs === undefined) {
    addError(errors, "hiredAt", "INVALID_FORMAT", "Hired date is invalid.");
  }

  if (rules.driver.requireVehicleAssignmentForDispatch && driver.status === "active" && isBlank(driver.defaultVehicleId)) {
    addError(
      errors,
      "defaultVehicleId",
      "BUSINESS_RULE",
      "Active drivers require a default vehicle assignment.",
    );
  }

  return buildResult(errors);
}

export function isDriverValid(driver: Driver, rules: CompanyBusinessRules): boolean {
  return validateDriver(driver, rules).valid;
}

export function validateInventoryStock(
  stock: InventoryStock,
  rules: CompanyBusinessRules,
): ValidationResult {
  const errors: ValidationError[] = [];

  if (isBlank(stock.warehouseId)) {
    addError(errors, "warehouseId", "REQUIRED", "Warehouse id is required.");
  }

  if (isBlank(stock.productId)) {
    addError(errors, "productId", "REQUIRED", "Product id is required.");
  }

  if (!isFiniteNumber(stock.quantityOnHand)) {
    addError(errors, "quantityOnHand", "INVALID_RANGE", "Quantity on hand must be a valid number.");
  }

  if (!isFiniteNumber(stock.quantityReserved)) {
    addError(errors, "quantityReserved", "INVALID_RANGE", "Quantity reserved must be a valid number.");
  }

  if (!isFiniteNumber(stock.reorderPoint)) {
    addError(errors, "reorderPoint", "INVALID_RANGE", "Reorder point must be a valid number.");
  }

  if (rules.warehouse.disallowNegativeStock && stock.quantityOnHand < 0) {
    addError(errors, "quantityOnHand", "BUSINESS_RULE", "Negative stock is not allowed.");
  }

  if (rules.warehouse.disallowNegativeStock && stock.quantityReserved < 0) {
    addError(errors, "quantityReserved", "BUSINESS_RULE", "Negative reserved stock is not allowed.");
  }

  if (stock.quantityReserved > stock.quantityOnHand) {
    addError(
      errors,
      "quantityReserved",
      "BUSINESS_RULE",
      "Reserved quantity cannot exceed quantity on hand.",
    );
  }

  if (stock.reorderPoint < rules.warehouse.minReorderPoint) {
    addError(
      errors,
      "reorderPoint",
      "BUSINESS_RULE",
      "Reorder point is below configured minimum.",
    );
  }

  const updatedAtTs = toTimestamp(stock.updatedAt);
  if (updatedAtTs === undefined) {
    addError(errors, "updatedAt", "INVALID_FORMAT", "Updated date is invalid.");
  }

  return buildResult(errors);
}

export function isInventoryStockValid(stock: InventoryStock, rules: CompanyBusinessRules): boolean {
  return validateInventoryStock(stock, rules).valid;
}

export function validateRoute(route: Route, rules: CompanyBusinessRules): ValidationResult {
  const errors: ValidationError[] = [];

  if (isBlank(route.id)) {
    addError(errors, "id", "REQUIRED", "Route id is required.");
  }

  if (isBlank(route.code)) {
    addError(errors, "code", "REQUIRED", "Route code is required.");
  }

  if (isBlank(route.warehouseId)) {
    addError(errors, "warehouseId", "REQUIRED", "Warehouse id is required.");
  }

  if (isBlank(route.driverId)) {
    addError(errors, "driverId", "REQUIRED", "Driver id is required.");
  }

  if (isBlank(route.vehicleId)) {
    addError(errors, "vehicleId", "REQUIRED", "Vehicle id is required.");
  }

  const routeDateTs = toTimestamp(route.date);
  if (routeDateTs === undefined) {
    addError(errors, "date", "INVALID_FORMAT", "Route date is invalid.");
  }

  const createdAtTs = toTimestamp(route.createdAt);
  if (createdAtTs === undefined) {
    addError(errors, "createdAt", "INVALID_FORMAT", "Route created date is invalid.");
  }

  if (!isFiniteNumber(route.plannedDistanceKm) || route.plannedDistanceKm < 0) {
    addError(errors, "plannedDistanceKm", "INVALID_RANGE", "Planned distance must be 0 or greater.");
  }

  if (!isFiniteNumber(route.plannedDurationMinutes) || route.plannedDurationMinutes <= 0) {
    addError(
      errors,
      "plannedDurationMinutes",
      "INVALID_RANGE",
      "Planned duration must be greater than 0.",
    );
  }

  if (route.stopPlans.length > rules.shipment.maxRouteStopsPerDriver) {
    addError(
      errors,
      "stopPlans",
      "BUSINESS_RULE",
      "Route exceeds max allowed stops per driver.",
    );
  }

  for (let index = 0; index < route.stopPlans.length; index += 1) {
    const stopPlan = route.stopPlans[index];

    if (stopPlan.sequence !== index + 1) {
      addError(
        errors,
        `stopPlans[${index}].sequence`,
        "DATE_COHERENCE",
        "Stop sequence must be contiguous and start at 1.",
      );
    }

    const arrivalTs = toTimestamp(stopPlan.plannedArrivalAt);
    const departureTs = toTimestamp(stopPlan.plannedDepartureAt);

    if (arrivalTs === undefined) {
      addError(
        errors,
        `stopPlans[${index}].plannedArrivalAt`,
        "INVALID_FORMAT",
        "Planned arrival date is invalid.",
      );
    }

    if (departureTs === undefined) {
      addError(
        errors,
        `stopPlans[${index}].plannedDepartureAt`,
        "INVALID_FORMAT",
        "Planned departure date is invalid.",
      );
    }

    if (arrivalTs !== undefined && departureTs !== undefined && arrivalTs > departureTs) {
      addError(
        errors,
        `stopPlans[${index}].plannedDepartureAt`,
        "DATE_COHERENCE",
        "Planned departure must be after or equal to planned arrival.",
      );
    }

    if (!isFiniteNumber(stopPlan.distanceFromPreviousKm) || stopPlan.distanceFromPreviousKm < 0) {
      addError(
        errors,
        `stopPlans[${index}].distanceFromPreviousKm`,
        "INVALID_RANGE",
        "Distance from previous stop must be 0 or greater.",
      );
    }
  }

  return buildResult(errors);
}

export function isRouteValid(route: Route, rules: CompanyBusinessRules): boolean {
  return validateRoute(route, rules).valid;
}
