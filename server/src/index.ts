import express, { Request, Response, NextFunction } from "express";
import cors from "cors";

import authRoutes from "./routes/auth";
import vehicleRoutes from "./routes/vehicles";
import driverRoutes from "./routes/drivers";
import tripRoutes from "./routes/trips";
import maintenanceRoutes from "./routes/maintenance";
import fuelExpenseRoutes from "./routes/fuelExpenses";
import reportRoutes from "./routes/reports";

const app = express();
const PORT = process.env.PORT || 3001;

const defaultOrigins = [
  "http://localhost:5173",
  "http://localhost:3000",
  "http://localhost:5500",
  "http://localhost:8080",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:5500",
  "http://127.0.0.1:8080",
];

const configuredOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const allowedOrigins = new Set([...defaultOrigins, ...configuredOrigins]);

// ── Middleware ──
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }
      if (process.env.NODE_ENV !== "production" && origin === "null") {
        callback(null, true);
        return;
      }
      callback(new Error("CORS origin not allowed"));
    },
    credentials: true,
  }),
);
app.use(express.json());

// ── Health ──
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// ── Routes ──
app.use("/api/auth", authRoutes);
app.use("/api/vehicles", vehicleRoutes);
app.use("/api/drivers", driverRoutes);
app.use("/api/trips", tripRoutes);
app.use("/api/maintenance", maintenanceRoutes);
app.use("/api", fuelExpenseRoutes); // /api/fuel, /api/expenses
app.use("/api/reports", reportRoutes);

// ── 404 & Global Error Handler ──
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API route not found" });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({ error: "Invalid JSON payload" });
    return;
  }
  if (err instanceof Error && err.message === "CORS origin not allowed") {
    res.status(403).json({ error: "CORS origin not allowed" });
    return;
  }
  res.status(500).json({ error: "Internal server error" });
});

export default app;

// ── Start (skipped in serverless environments like Vercel) ──
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`🚀 TransitOps API running on http://localhost:${PORT}`);
  });
}
