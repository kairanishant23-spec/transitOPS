import { z } from "zod";

export const VALID_ROLES = [
  "Admin",
  "Fleet Manager",
  "Driver",
  "Safety Officer",
  "Financial Analyst",
] as const;

export const VEHICLE_STATUSES = [
  "Available",
  "On Trip",
  "In Shop",
  "Retired",
] as const;

export const DRIVER_STATUSES = [
  "Available",
  "On Trip",
  "Off Duty",
  "Suspended",
] as const;

export const EXPENSE_CATEGORIES = [
  "Fuel",
  "Toll",
  "Maintenance",
  "Insurance",
  "Other",
] as const;

export const dateStringSchema = z
  .string()
  .trim()
  .min(1, "Date is required")
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: "Invalid date format",
  })
  .transform((value) => new Date(value));

export function getParamId(raw: string | string[] | undefined): string {
  return Array.isArray(raw) ? raw[0] ?? "" : raw ?? "";
}

export function isPrismaCode(err: unknown, code: string): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === code
  );
}

export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
