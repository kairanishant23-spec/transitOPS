import { Router, Request, Response } from "express";
import { z } from "zod";
import { authenticate, authorize } from "../middleware/auth";
import { prisma } from "../utils/prisma";
import { dateStringSchema, EXPENSE_CATEGORIES, HttpError } from "../utils/validation";

const router = Router();

// ─── Fuel Logs ───
const fuelSchema = z.object({
  vehicleId: z.string().trim().min(1),
  litres: z.number().positive(),
  cost: z.number().min(0),
  distance: z.number().min(0).default(0),
  date: dateStringSchema.optional(),
});

router.get("/fuel", authenticate, async (_req: Request, res: Response) => {
  try {
    const logs = await prisma.fuelLog.findMany({
      orderBy: { createdAt: "desc" },
      include: { vehicle: { select: { registrationNumber: true, model: true } } },
    });
    res.json(logs);
  } catch {
    res.status(500).json({ error: "Failed to fetch fuel logs" });
  }
});

router.post(
  "/fuel",
  authenticate,
  authorize("Admin", "Fleet Manager", "Financial Analyst", "Driver"),
  async (req: Request, res: Response) => {
    try {
      const body = fuelSchema.parse(req.body);
      const recordDate = body.date ?? new Date();

      const log = await prisma.$transaction(async (tx) => {
        const vehicle = await tx.vehicle.findUnique({ where: { id: body.vehicleId } });
        if (!vehicle) throw new HttpError(404, "Vehicle not found");

        const createdLog = await tx.fuelLog.create({
          data: {
            vehicleId: body.vehicleId,
            litres: body.litres,
            cost: body.cost,
            distance: body.distance,
            date: recordDate,
          },
        });

        await tx.expense.create({
          data: {
            vehicleId: body.vehicleId,
            category: "Fuel",
            amount: body.cost,
            litres: body.litres,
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
      res.status(500).json({ error: "Failed to log fuel" });
    }
  },
);

// ─── Expenses ───
const expenseSchema = z.object({
  vehicleId: z.string().trim().min(1),
  category: z.enum(EXPENSE_CATEGORIES),
  amount: z.number().min(0),
  litres: z.number().min(0).optional().default(0),
  date: dateStringSchema.optional(),
});

router.get("/expenses", authenticate, async (_req: Request, res: Response) => {
  try {
    const expenses = await prisma.expense.findMany({
      orderBy: { createdAt: "desc" },
      include: { vehicle: { select: { registrationNumber: true, model: true } } },
    });
    res.json(expenses);
  } catch {
    res.status(500).json({ error: "Failed to fetch expenses" });
  }
});

router.post(
  "/expenses",
  authenticate,
  authorize("Admin", "Fleet Manager", "Financial Analyst"),
  async (req: Request, res: Response) => {
    try {
      const body = expenseSchema.parse(req.body);
      const recordDate = body.date ?? new Date();
      const litres = body.category === "Fuel" ? body.litres : 0;

      if (body.category === "Fuel" && litres <= 0) {
        res.status(400).json({ error: "Fuel expenses must include positive litres" });
        return;
      }

      const expense = await prisma.$transaction(async (tx) => {
        const vehicle = await tx.vehicle.findUnique({ where: { id: body.vehicleId } });
        if (!vehicle) throw new HttpError(404, "Vehicle not found");

        const createdExpense = await tx.expense.create({
          data: {
            vehicleId: body.vehicleId,
            category: body.category,
            amount: body.amount,
            litres,
            date: recordDate,
          },
        });

        if (body.category === "Fuel") {
          await tx.fuelLog.create({
            data: {
              vehicleId: body.vehicleId,
              litres,
              cost: body.amount,
              distance: 0,
              date: recordDate,
            },
          });
        }

        return createdExpense;
      });

      res.status(201).json(expense);
    } catch (err: unknown) {
      if (err instanceof HttpError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      if (err instanceof z.ZodError) {
        res.status(400).json({ error: "Validation failed", details: err.errors });
        return;
      }
      res.status(500).json({ error: "Failed to log expense" });
    }
  },
);

export default router;
