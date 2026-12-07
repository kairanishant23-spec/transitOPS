import { Router, Request, Response } from "express";
import { z } from "zod";
import { authenticate, authorize } from "../middleware/auth";
import { prisma } from "../utils/prisma";
import { dateStringSchema, getParamId, HttpError } from "../utils/validation";

const router = Router();

const maintenanceSchema = z.object({
  vehicleId: z.string().trim().min(1),
  description: z.string().trim().min(3),
  cost: z.number().min(0).default(0),
  status: z.enum(["Open", "Closed"]).default("Open"),
  date: dateStringSchema.optional(),
});

// GET /api/maintenance
router.get("/", authenticate, async (_req: Request, res: Response) => {
  try {
    const logs = await prisma.maintenanceLog.findMany({
      orderBy: { createdAt: "desc" },
      include: { vehicle: { select: { registrationNumber: true, model: true } } },
    });
    res.json(logs);
  } catch {
    res.status(500).json({ error: "Failed to fetch maintenance logs" });
  }
});

// POST /api/maintenance
router.post(
  "/",
  authenticate,
  authorize("Admin", "Fleet Manager", "Safety Officer"),
  async (req: Request, res: Response) => {
    try {
      const body = maintenanceSchema.parse(req.body);
      const recordDate = body.date ?? new Date();

      const log = await prisma.$transaction(async (tx) => {
        const vehicle = await tx.vehicle.findUnique({ where: { id: body.vehicleId } });
        if (!vehicle) throw new HttpError(404, "Vehicle not found");

        if (body.status === "Open") {
          if (vehicle.status === "On Trip") {
            throw new HttpError(400, "Cannot put a vehicle currently On Trip into maintenance");
          }
          if (vehicle.status === "Retired") {
            throw new HttpError(400, "Cannot open maintenance on a Retired vehicle");
          }
        }

        const createdLog = await tx.maintenanceLog.create({
          data: {
            vehicleId: body.vehicleId,
            description: body.description,
            cost: body.cost,
            status: body.status,
            date: recordDate,
          },
        });

        if (body.status === "Open") {
          await tx.vehicle.update({
            where: { id: body.vehicleId },
            data: { status: "In Shop" },
          });
        }

        await tx.expense.create({
          data: {
            vehicleId: body.vehicleId,
            category: "Maintenance",
            amount: body.cost,
            date: recordDate,
          },
        });

        return createdLog;
      });

      res.status(201).json(log);
    } catch (err: unknown) {
      if (err instanceof HttpError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      if (err instanceof z.ZodError) {
        res.status(400).json({ error: "Validation failed", details: err.errors });
        return;
      }
      res.status(500).json({ error: "Failed to create maintenance log" });
    }
  },
);

// PUT /api/maintenance/:id/close
router.put(
  "/:id/close",
  authenticate,
  authorize("Admin", "Fleet Manager", "Safety Officer"),
  async (req: Request, res: Response) => {
    try {
      const id = getParamId(req.params.id);

      const updated = await prisma.$transaction(async (tx) => {
        const log = await tx.maintenanceLog.findUnique({ where: { id } });
        if (!log) throw new HttpError(404, "Maintenance log not found");
        if (log.status === "Closed") throw new HttpError(400, "Already closed");

        const closedLog = await tx.maintenanceLog.update({
          where: { id },
          data: { status: "Closed" },
        });

        const remainingOpen = await tx.maintenanceLog.count({
          where: { vehicleId: log.vehicleId, status: "Open" },
        });

        const vehicle = await tx.vehicle.findUnique({ where: { id: log.vehicleId } });
        if (vehicle && vehicle.status === "In Shop" && remainingOpen === 0) {
          await tx.vehicle.update({
            where: { id: log.vehicleId },
            data: { status: "Available" },
          });
        }

        return closedLog;
      });

      res.json(updated);
    } catch (err: unknown) {
      if (err instanceof HttpError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: "Failed to close maintenance log" });
    }
  },
);

export default router;
