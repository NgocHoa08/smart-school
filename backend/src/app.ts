import express from "express";
import cors from "cors";
import { initDatabase } from "./config/supabase.js";
import { apiRouter } from "./routes/api.js";

export const app = express();

app.use(
  cors({
    origin: true,
    exposedHeaders: ["X-Correlation-Id"],
  })
);
app.use(express.json({ limit: "8mb" }));

function normalizeUnicodeNfc(val: unknown): unknown {
  if (typeof val === "string") {
    if (val.startsWith("data:")) return val;
    return val.normalize("NFC");
  }
  if (Array.isArray(val)) return val.map(normalizeUnicodeNfc);
  if (val && typeof val === "object") {
    for (const k of Object.keys(val as Record<string, unknown>)) {
      (val as Record<string, unknown>)[k] = normalizeUnicodeNfc((val as Record<string, unknown>)[k]);
    }
  }
  return val;
}

app.use((req, res, next) => {
  res.setHeader("X-Served-Region", process.env.VERCEL_REGION || "local");
  if (req.body && typeof req.body === "object") {
    normalizeUnicodeNfc(req.body);
  }
  next();
});

// Khởi tạo kết nối CSDL (cache singleton promise, chạy 1 lần khi cold-start trên Vercel Serverless)
app.use(async (_req, _res, next) => {
  try {
    await initDatabase();
    next();
  } catch (err) {
    next(err);
  }
});

app.use(["/api/v1", "/v1"], apiRouter);

if (!process.env.VERCEL) {
  app.get("/", (_req, res) => {
    res.redirect("http://localhost:5173/");
  });
}

export default app;
