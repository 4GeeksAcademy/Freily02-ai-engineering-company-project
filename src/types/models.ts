export type ISODateString = string;
export type UUID = string;

export type CountryCode = "MX" | "ES";
export type CurrencyCode = "MXN" | "EUR";
export type DistanceUnit = "km";
export type WeightUnit = "kg";

export type DeliveryServiceLevel = "same_day" | "next_day" | "scheduled";
export type ShipmentStatus =
  | "created"
  | "ready_for_pickup"
  | "in_transit"
  | "out_for_delivery"
  | "delivered"
  | "failed_attempt"
  | "returned"
  | "cancelled";

export type StopType = "pickup" | "delivery" | "return";
export type VehicleType = "bike" | "motorbike" | "car" | "van" | "truck";
export type DriverStatus = "active" | "inactive" | "on_route" | "suspended";
export type IncidentSeverity = "low" | "medium" | "high" | "critical";
export type InventoryMovementType = "inbound" | "outbound" | "adjustment" | "transfer";

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface Address {
  streetLine1: string;
  streetLine2?: string;
  city: string;
  stateOrProvince: string;
  postalCode: string;
  countryCode: CountryCode;
  geoPoint?: GeoPoint;
}

export interface TimeWindow {
  startAt: ISODateString;
  endAt: ISODateString;
}

export interface Customer {
  id: UUID;
  legalName: string;
  email: string;
  phone: string;
  billingAddress: Address;
  createdAt: ISODateString;
  isActive: boolean;
}

export interface Warehouse {
  id: UUID;
  code: string;
  name: string;
  address: Address;
  timezone: string;
  capacityUnits: number;
  currentOccupancyUnits: number;
  isActive: boolean;
}

export interface Vehicle {
  id: UUID;
  plateNumber: string;
  type: VehicleType;
  maxPayloadKg: number;
  maxVolumeM3: number;
  isRefrigerated: boolean;
  countryCode: CountryCode;
  isActive: boolean;
}

export interface Driver {
  id: UUID;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  licenseNumber: string;
  status: DriverStatus;
  homeWarehouseId: UUID;
  defaultVehicleId?: UUID;
  hiredAt: ISODateString;
}

export interface Product {
  id: UUID;
  sku: string;
  name: string;
  unitWeightKg: number;
  unitVolumeM3: number;
  requiresColdChain: boolean;
  unitDeclaredValue: number;
  currency: CurrencyCode;
  isHazardous: boolean;
}

export interface InventoryStock {
  warehouseId: UUID;
  productId: UUID;
  quantityOnHand: number;
  quantityReserved: number;
  reorderPoint: number;
  updatedAt: ISODateString;
}

export interface InventoryMovement {
  id: UUID;
  warehouseId: UUID;
  productId: UUID;
  movementType: InventoryMovementType;
  quantity: number;
  reason: string;
  referenceId?: UUID;
  occurredAt: ISODateString;
}

export interface ParcelDimensions {
  lengthCm: number;
  widthCm: number;
  heightCm: number;
}

export interface Parcel {
  id: UUID;
  shipmentId: UUID;
  trackingCode: string;
  dimensions: ParcelDimensions;
  weightKg: number;
  declaredValue: number;
  currency: CurrencyCode;
  requiresSignature: boolean;
  requiresIdCheck: boolean;
  isFragile: boolean;
}

export interface DeliveryStop {
  id: UUID;
  shipmentId: UUID;
  type: StopType;
  sequence: number;
  address: Address;
  contactName: string;
  contactPhone: string;
  etaAt?: ISODateString;
  ataAt?: ISODateString;
  timeWindow?: TimeWindow;
  notes?: string;
}

export interface Shipment {
  id: UUID;
  customerId: UUID;
  originWarehouseId: UUID;
  destinationAddress: Address;
  serviceLevel: DeliveryServiceLevel;
  status: ShipmentStatus;
  requestedPickupAt: ISODateString;
  promisedDeliveryAt: ISODateString;
  deliveredAt?: ISODateString;
  routeId?: UUID;
  assignedDriverId?: UUID;
  assignedVehicleId?: UUID;
  totalWeightKg: number;
  totalVolumeM3: number;
  declaredValue: number;
  currency: CurrencyCode;
  deliveryAttemptCount: number;
  proofOfDeliveryUrl?: string;
  cancellationReason?: string;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface RouteStopPlan {
  stopId: UUID;
  sequence: number;
  plannedArrivalAt: ISODateString;
  plannedDepartureAt: ISODateString;
  distanceFromPreviousKm: number;
}

export interface Route {
  id: UUID;
  code: string;
  date: ISODateString;
  warehouseId: UUID;
  driverId: UUID;
  vehicleId: UUID;
  status: "planned" | "in_progress" | "completed" | "cancelled";
  stopPlans: RouteStopPlan[];
  plannedDistanceKm: number;
  actualDistanceKm?: number;
  plannedDurationMinutes: number;
  actualDurationMinutes?: number;
  createdAt: ISODateString;
}

export interface TrackingEvent {
  id: UUID;
  shipmentId: UUID;
  eventType:
    | "label_created"
    | "picked_up"
    | "arrived_hub"
    | "departed_hub"
    | "out_for_delivery"
    | "delivered"
    | "failed_attempt"
    | "returned_to_sender";
  eventAt: ISODateString;
  location?: GeoPoint;
  description: string;
  actorId?: UUID;
}

export interface Incident {
  id: UUID;
  shipmentId?: UUID;
  routeId?: UUID;
  driverId?: UUID;
  warehouseId?: UUID;
  severity: IncidentSeverity;
  category: "delay" | "damage" | "loss" | "safety" | "system";
  description: string;
  openedAt: ISODateString;
  resolvedAt?: ISODateString;
  resolutionNotes?: string;
}

export interface ShipmentValidationRules {
  maxWeightKg: number;
  maxLengthCm: number;
  maxWidthCm: number;
  maxHeightCm: number;
  maxDeclaredValueByCurrency: Record<CurrencyCode, number>;
  maxDeliveryAttempts: number;
  maxRouteStopsPerDriver: number;
  requireProofOfDelivery: boolean;
  requireSignatureFromValue: number;
  allowedServiceLevels: DeliveryServiceLevel[];
}

export interface WarehouseValidationRules {
  maxOccupancyRatio: number;
  minReorderPoint: number;
  requireColdChainZoneForColdProducts: boolean;
  disallowNegativeStock: boolean;
}

export interface DriverValidationRules {
  maxDrivingMinutesPerShift: number;
  maxRoutesPerDay: number;
  requireActiveLicense: boolean;
  requireVehicleAssignmentForDispatch: boolean;
}

export interface CompanyBusinessRules {
  shipment: ShipmentValidationRules;
  warehouse: WarehouseValidationRules;
  driver: DriverValidationRules;
}

export interface ReportPeriod {
  from: ISODateString;
  to: ISODateString;
}

export interface ReportFilters {
  countryCodes?: CountryCode[];
  warehouseIds?: UUID[];
  customerIds?: UUID[];
  driverIds?: UUID[];
  serviceLevels?: DeliveryServiceLevel[];
}

export interface ReportMeta {
  generatedAt: ISODateString;
  period: ReportPeriod;
  filters: ReportFilters;
}

export interface OnTimeDeliveryMetrics {
  totalDelivered: number;
  deliveredOnTime: number;
  deliveredLate: number;
  onTimeRate: number;
  averageDelayMinutes: number;
}

export interface OnTimeDeliveryReport {
  meta: ReportMeta;
  metrics: OnTimeDeliveryMetrics;
}

export interface WarehouseThroughputMetrics {
  warehouseId: UUID;
  inboundUnits: number;
  outboundUnits: number;
  netUnits: number;
  avgOccupancyRatio: number;
  stockoutEvents: number;
}

export interface WarehouseThroughputReport {
  meta: ReportMeta;
  rows: WarehouseThroughputMetrics[];
}

export interface DriverPerformanceMetrics {
  driverId: UUID;
  completedStops: number;
  failedStops: number;
  onTimeStops: number;
  averageStopDurationMinutes: number;
  incidentsCount: number;
  customerRatingAverage: number;
}

export interface DriverPerformanceReport {
  meta: ReportMeta;
  rows: DriverPerformanceMetrics[];
}

export interface DeliveryFailureMetrics {
  reason: string;
  count: number;
  percentage: number;
}

export interface DeliveryFailuresReport {
  meta: ReportMeta;
  totalFailures: number;
  rows: DeliveryFailureMetrics[];
}
