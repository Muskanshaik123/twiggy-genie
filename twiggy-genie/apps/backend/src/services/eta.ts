/**
 * ETA calculation helpers.
 *
 * ETA = max(dish prep_minutes in cart) + haversine(restaurant → delivery) * 3 min/km
 */

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Haversine distance in kilometres between two lat/lng points.
 */
export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R    = 6371; // Earth radius in km
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export interface EtaInput {
  /** Max prep time (minutes) across all dishes in the order */
  maxPrepMinutes: number;
  restaurantLat: number;
  restaurantLng: number;
  deliveryLat:   number;
  deliveryLng:   number;
}

/**
 * Returns estimated delivery time in minutes.
 * Formula: max_prep + distance_km * 3
 */
export function calculateEta(input: EtaInput): number {
  const distKm  = haversineKm(
    input.restaurantLat,
    input.restaurantLng,
    input.deliveryLat,
    input.deliveryLng
  );
  const driveMins = distKm * 3;
  return Math.ceil(input.maxPrepMinutes + driveMins);
}
