export const ACTIVE_RESERVATION_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "CHECKED_IN",
  "SEATED",
] as const;

export const RESERVATION_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "CHECKED_IN",
  "SEATED",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
] as const;

export const TABLE_STATUSES = ["AVAILABLE", "RESERVED", "OCCUPIED", "CLEANING"] as const;

export const DEFAULT_DURATION = Number(process.env.RESERVATION_DURATION_MINUTES || 90);

export const OPEN_TIME = "11:00";
export const CLOSE_TIME = "22:00";

export const RESTAURANT = {
  name: "SeatFlow Bistro",
  tagline: "Smart Reservations. Smarter Seating.",
  address: "14 Garden Lane, Riverside",
  phone: "+91 98765 43210",
  hours: "11:00 AM – 10:00 PM",
  description:
    "A warm dining room with window tables, a family hall, and a private alcove. SeatFlow recommends the smallest table that fits your party, so every guest is seated well.",
};
