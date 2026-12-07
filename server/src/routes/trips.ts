import { Router, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { authenticate, authorize } from "../middleware/auth";
import { prisma } from "../utils/prisma";
import { getParamId, HttpError } from "../utils/validation";

const router = Router();

const tripSchema = z.object({
  vehicleId: z.string().trim().min(1),
  driverId: z.string().trim().min(1),
  source: z.string().trim().min(1),
  destination: z.string().trim().min(1),
  cargoWeight: z.number().min(0).default(0),
  distance: z.number().min(0).default(0),
  revenue: z.number().min(0).default(0),
});

const completeSchema = z.object({
  endOdometer: z.number().min(0).optional(),
  fuelConsumed: z.number().min(0).default(0),
  revenue: z.number().min(0).optional(),
});

async function validateTripAssignment(
  tx: Prisma.TransactionClient,
  vehicleId: string,
  driverId: string,
  cargoWeight: number,
) {
  const vehicle = await tx.vehicle.findUnique({ where: { id: vehicleId } });
  if (!vehicle) throw new HttpError(404, "Vehicle not found");
  if (vehicle.status !== "Available") {
    throw new HttpError(400, `Vehicle is ${vehicle.status}. Must be Available.`);
  }

  const driver = await tx.driver.findUnique({ where: { id: driverId } });
  if (!driver) throw new HttpError(404, "Driver not found");
  if (driver.status === "Suspended") {
    throw new HttpError(400, "Driver is suspended and cannot be assigned");
  }
  if (driver.status !== "Available") {
    throw new HttpError(400, `Driver is ${driver.status}. Must be Available.`);
  }

  if (new Date(driver.licenseExpiry) < new Date()) {
    throw new HttpError(400, "Driver's license has expired");
  }

  if (cargoWeight > vehicle.capacity) {
    throw new HttpError(
      400,
      `Cargo weight (${cargoWeight}kg) exceeds vehicle capacity (${vehicle.capacity}kg)`,
    );
  }

  return { vehicle, driver };
}

// GET /api/trips
router.get("/", authenticate, async (_req: Request, res: Response) => {
  try {
    const trips = await prisma.trip.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        vehicle: { select: { registrationNumber: true, model: true } },
        driver: { select: { name: true } },
      },
    });
    res.json(trips);
  } catch {
    res.status(500).json({ error: "Failed to fetch trips" });
  }
});

// POST /api/trips — Create a new trip (Draft)
router.post("/", authenticate, authorize("Admin", "Fleet Manager"), async (req: Request, res: Response) => {
  try {
    const body = tripSchema.parse(req.body);

    const trip = await prisma.$transaction(async (tx) => {
      await validateTripAssignment(tx, body.vehicleId, body.driverId, body.cargoWeight);
      return tx.trip.create({ data: { ...body, status: "Draft" } });
    });

    res.status(201).json(trip);
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: "Validation failed", details: err.errors });
      return;
    }
    res.status(500).json({ error: "Failed to create trip" });
  }
});

// PUT /api/trips/:id/dispatch
router.put("/:id/dispatch", authenticate, authorize("Admin", "Fleet Manager"), async (req: Request, res: Response) => {
  try {
    const id = getParamId(req.params.id);

    const updated = await prisma.$transaction(async (tx) => {
      const trip = await tx.trip.findUnique({ where: { id } });
      if (!trip) throw new HttpError(404, "Trip not found");
      if (trip.status !== "Draft") {
        throw new HttpError(400, `Cannot dispatch: trip status is ${trip.status}`);
      }

      // Re-validate atomically at dispatch time to prevent double-booking
      await validateTripAssignment(tx, trip.vehicleId, trip.driverId, trip.cargoWeight);

      const updatedTrip = await tx.trip.update({
        where: { id },
        data: { status: "Dispatched" },
      });
      await tx.vehicle.update({
        where: { id: trip.vehicleId },
        data: { status: "On Trip" },
      });
      await tx.driver.update({
        where: { id: trip.driverId },
        data: { status: "On Trip" },
      });

      return updatedTrip;
    });

    res.json(updated);
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: "Failed to dispatch trip" });
  }
});

// PUT /api/trips/:id/complete
router.put("/:id/complete", authenticate, authorize("Admin", "Fleet Manager", "Driver"), async (req: Request, res: Response) => {
  try {
    const id = getParamId(req.params.id);
    const body = completeSchema.parse(req.body);

    const updated = await prisma.$transaction(async (tx) => {
      const trip = await tx.trip.findUnique({ where: { id } });
      if (!trip) throw new HttpError(404, "Trip not found");
      if (trip.status !== "Dispatched") {
        throw new HttpError(400, `Cannot complete: trip status is ${trip.status}`);
      }

      const vehicle = await tx.vehicle.findUnique({ where: { id: trip.vehicleId } });
      if (!vehicle) throw new HttpError(404, "Vehicle not found");

      if (body.endOdometer !== undefined && body.endOdometer < vehicle.odometer) {
        throw new HttpError(
          400,
          `End odometer (${body.endOdometer}) cannot be less than current vehicle odometer (${vehicle.odometer})`,
        );
      }

      const nextOdometer =
        body.endOdometer !== undefined ? body.endOdometer : vehicle.odometer + trip.distance;
      const finalRevenue = body.revenue !== undefined ? body.revenue : trip.revenue;

      const updatedTrip = await tx.trip.update({
        where: { id },
        data: {
          status: "Completed",
          endOdometer: nextOdometer,
          fuelConsumed: body.fuelConsumed,
          revenue: finalRevenue,
        },
      });

      const openMaintCount = await tx.maintenanceLog.count({
        where: { vehicleId: trip.vehicleId, status: "Open" },
      });
      const nextVehicleStatus =
        vehicle.status === "Retired"
          ? "Retired"
          : openMaintCount > 0
            ? "In Shop"
            : "Available";

      await tx.vehicle.update({
        where: { id: trip.vehicleId },
        data: { status: nextVehicleStatus, odometer: nextOdometer },
      });

      const driver = await tx.driver.findUnique({ where: { id: trip.driverId } });
      if (driver && driver.status === "On Trip") {
        await tx.driver.update({
          where: { id: trip.driverId },
          data: { status: "Available" },
        });
      }

      if (body.fuelConsumed > 0) {
        const estimatedCost = +(body.fuelConsumed * 90).toFixed(2);
        await tx.fuelLog.create({
          data: {
            vehicleId: trip.vehicleId,
            litres: body.fuelConsumed,
            cost: estimatedCost,
            distance: trip.distance,
          },
        });
        await tx.expense.create({
          data: {
            vehicleId: trip.vehicleId,
            category: "Fuel",
            amount: estimatedCost,
            litres: body.fuelConsumed,
          },
        });
      }

      return updatedTrip;
    });

    res.json(updated);
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: "Validation failed", details: err.errors });
      return;
    }
    res.status(500).json({ error: "Failed to complete trip" });
  }
});

// PUT /api/trips/:id/cancel
router.put("/:id/cancel", authenticate, authorize("Admin", "Fleet Manager", "Driver"), async (req: Request, res: Response) => {
  try {
    const id = getParamId(req.params.id);

    const updated = await prisma.$transaction(async (tx) => {
      const trip = await tx.trip.findUnique({ where: { id } });
      if (!trip) throw new HttpError(404, "Trip not found");
      if (trip.status === "Completed" || trip.status === "Cancelled") {
        throw new HttpError(400, `Cannot cancel: trip is already ${trip.status}`);
      }

      const cancelledTrip = await tx.trip.update({
        where: { id },
        data: { status: "Cancelled" },
      });

      if (trip.status === "Dispatched") {
        const vehicle = await tx.vehicle.findUnique({ where: { id: trip.vehicleId } });
        if (vehicle && vehicle.status === "On Trip") {
          const openMaintCount = await tx.maintenanceLog.count({
            where: { vehicleId: trip.vehicleId, status: "Open" },
          });
          await tx.vehicle.update({
            where: { id: trip.vehicleId },
            data: { status: openMaintCount > 0 ? "In Shop" : "Available" },
          });
        }

        const driver = await tx.driver.findUnique({ where: { id: trip.driverId } });
        if (driver && driver.status === "On Trip") {
          await tx.driver.update({
            where: { id: trip.driverId },
            data: { status: "Available" },
          });
        }
      }

      return cancelledTrip;
    });

    res.json(updated);
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: "Failed to cancel trip" });
  }
});

export default router;
