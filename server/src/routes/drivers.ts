import { Router, Request, Response } from "express";
import { z } from "zod";
import { authenticate, authorize } from "../middleware/auth";
import { prisma } from "../utils/prisma";
import { dateStringSchema, DRIVER_STATUSES, getParamId } from "../utils/validation";

const router = Router();

const driverSchema = z.object({
  name: z.string().trim().min(2),
  licenseNumber: z.string().trim().min(2).transform((s) => s.toUpperCase()),
  licenseCategory: z.string().trim().min(1).default("Standard"),
  licenseExpiry: dateStringSchema,
  phone: z.string().trim().optional().nullable(),
  safetyScore: z.number().min(0).max(100).default(100),
  status: z.enum(DRIVER_STATUSES).default("Available"),
  imageUrl: z.string().url().optional().nullable(),
});

// GET /api/drivers
router.get("/", authenticate, async (_req: Request, res: Response) => {
  try {
    const drivers = await prisma.driver.findMany({
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { trips: true } } },
    });
    res.json(drivers);
  } catch {
    res.status(500).json({ error: "Failed to fetch drivers" });
  }
});

// POST /api/drivers
router.post("/", authenticate, authorize("Admin", "Fleet Manager"), async (req: Request, res: Response) => {
  try {
    const body = driverSchema.parse(req.body);
    if (body.status === "On Trip") {
      res.status(400).json({ error: "New drivers cannot be created directly in On Trip status" });
      return;
    }

    const exists = await prisma.driver.findUnique({ where: { licenseNumber: body.licenseNumber } });
    if (exists) {
      res.status(409).json({ error: "License number already registered" });
      return;
    }

    const driver = await prisma.driver.create({ data: body });
    res.status(201).json(driver);
  } catch (err: unknown) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: "Validation failed", details: err.errors });
      return;
    }
    res.status(500).json({ error: "Failed to create driver" });
  }
});

// PUT /api/drivers/:id
router.put("/:id", authenticate, authorize("Admin", "Fleet Manager"), async (req: Request, res: Response) => {
  try {
    const id = getParamId(req.params.id);
    const body = driverSchema.partial().parse(req.body);

    const current = await prisma.driver.findUnique({
      where: { id },
      include: { trips: { where: { status: "Dispatched" }, select: { id: true } } },
    });
    if (!current) {
      res.status(404).json({ error: "Driver not found" });
      return;
    }

    if (body.status === "On Trip" && current.status !== "On Trip") {
      res.status(400).json({ error: "Driver status can only become On Trip via trip dispatch" });
      return;
    }
    if (body.status && body.status !== current.status && current.trips.length > 0) {
      res.status(400).json({ error: "Cannot change status while driver is on an active trip" });
      return;
    }

    if (body.licenseNumber) {
      const exists = await prisma.driver.findFirst({
        where: { licenseNumber: body.licenseNumber, NOT: { id } },
      });
      if (exists) {
        res.status(409).json({ error: "License number already registered" });
        return;
      }
    }

    const driver = await prisma.driver.update({ where: { id }, data: body });
    res.json(driver);
  } catch (err: unknown) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: "Validation failed", details: err.errors });
      return;
    }
    res.status(500).json({ error: "Failed to update driver" });
  }
});

// DELETE /api/drivers/:id
router.delete("/:id", authenticate, authorize("Admin", "Fleet Manager"), async (req: Request, res: Response) => {
  try {
    const id = getParamId(req.params.id);
    const driver = await prisma.driver.findUnique({
      where: { id },
      include: { _count: { select: { trips: true } } },
    });
    if (!driver) {
      res.status(404).json({ error: "Driver not found" });
      return;
    }
    if (driver.status === "On Trip") {
      res.status(409).json({ error: "Drivers on active trips cannot be deleted" });
      return;
    }
    if (driver._count.trips > 0) {
      res.status(409).json({ error: "Driver has trip history and cannot be deleted. Suspend or mark Off Duty instead." });
      return;
    }

    await prisma.driver.delete({ where: { id } });
    res.json({ message: "Driver deleted" });
  } catch {
    res.status(500).json({ error: "Failed to delete driver" });
  }
});

export default router;
