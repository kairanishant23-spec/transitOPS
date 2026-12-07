import { Router, Request, Response } from "express";
import { z } from "zod";
import { authenticate, authorize } from "../middleware/auth";
import { prisma } from "../utils/prisma";
import { getParamId, VEHICLE_STATUSES } from "../utils/validation";

const router = Router();

const vehicleSchema = z.object({
  registrationNumber: z.string().trim().min(2).transform((s) => s.toUpperCase()),
  model: z.string().trim().min(1),
  type: z.string().trim().min(1),
  capacity: z.number().min(0).default(0),
  odometer: z.number().min(0).default(0),
  acquisitionCost: z.number().min(0).default(0),
  region: z.string().trim().min(1).optional().default("Unassigned"),
  status: z.enum(VEHICLE_STATUSES).default("Available"),
  imageUrl: z.string().url().optional().nullable(),
});

// GET /api/vehicles
router.get("/", authenticate, async (_req: Request, res: Response) => {
  try {
    const vehicles = await prisma.vehicle.findMany({
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { trips: true, maintenanceLogs: true } } },
    });
    res.json(vehicles);
  } catch {
    res.status(500).json({ error: "Failed to fetch vehicles" });
  }
});

// POST /api/vehicles
router.post("/", authenticate, authorize("Admin", "Fleet Manager"), async (req: Request, res: Response) => {
  try {
    const body = vehicleSchema.parse(req.body);
    if (body.status === "On Trip") {
      res.status(400).json({ error: "New vehicles cannot be created directly in On Trip status" });
      return;
    }

    const exists = await prisma.vehicle.findUnique({
      where: { registrationNumber: body.registrationNumber },
    });
    if (exists) {
      res.status(409).json({ error: "Vehicle registration number must be unique" });
      return;
    }

    const vehicle = await prisma.vehicle.create({ data: body });
    res.status(201).json(vehicle);
  } catch (err: unknown) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: "Validation failed", details: err.errors });
      return;
    }
    res.status(500).json({ error: "Failed to create vehicle" });
  }
});

// PUT /api/vehicles/:id
router.put("/:id", authenticate, authorize("Admin", "Fleet Manager"), async (req: Request, res: Response) => {
  try {
    const id = getParamId(req.params.id);
    const body = vehicleSchema.partial().parse(req.body);

    const current = await prisma.vehicle.findUnique({
      where: { id },
      include: {
        trips: { where: { status: "Dispatched" }, select: { id: true } },
        maintenanceLogs: { where: { status: "Open" }, select: { id: true } },
      },
    });
    if (!current) {
      res.status(404).json({ error: "Vehicle not found" });
      return;
    }

    if (body.status === "On Trip" && current.status !== "On Trip") {
      res.status(400).json({ error: "Vehicle status can only become On Trip via trip dispatch" });
      return;
    }
    if (body.status && body.status !== current.status) {
      if (current.trips.length > 0) {
        res.status(400).json({ error: "Cannot change status while vehicle is on an active trip" });
        return;
      }
      if (current.maintenanceLogs.length > 0 && body.status === "Available") {
        res.status(400).json({ error: "Close open maintenance logs before marking vehicle Available" });
        return;
      }
    }

    if (body.registrationNumber) {
      const exists = await prisma.vehicle.findFirst({
        where: { registrationNumber: body.registrationNumber, NOT: { id } },
      });
      if (exists) {
        res.status(409).json({ error: "Vehicle registration number must be unique" });
        return;
      }
    }

    const vehicle = await prisma.vehicle.update({ where: { id }, data: body });
    res.json(vehicle);
  } catch (err: unknown) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: "Validation failed", details: err.errors });
      return;
    }
    res.status(500).json({ error: "Failed to update vehicle" });
  }
});

// DELETE /api/vehicles/:id
router.delete("/:id", authenticate, authorize("Admin", "Fleet Manager"), async (req: Request, res: Response) => {
  try {
    const id = getParamId(req.params.id);
    const vehicle = await prisma.vehicle.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            trips: true,
            maintenanceLogs: true,
            fuelLogs: true,
            expenses: true,
          },
        },
      },
    });
    if (!vehicle) {
      res.status(404).json({ error: "Vehicle not found" });
      return;
    }
    if (vehicle.status === "On Trip") {
      res.status(409).json({ error: "Vehicles on active trips cannot be deleted" });
      return;
    }
    const totalHistory =
      vehicle._count.trips +
      vehicle._count.maintenanceLogs +
      vehicle._count.fuelLogs +
      vehicle._count.expenses;
    if (totalHistory > 0) {
      res.status(409).json({
        error: "Vehicle has historical trips, maintenance, fuel, or expense records. Mark it Retired instead.",
      });
      return;
    }

    await prisma.vehicle.delete({ where: { id } });
    res.json({ message: "Vehicle deleted" });
  } catch {
    res.status(500).json({ error: "Failed to delete vehicle" });
  }
});

export default router;
