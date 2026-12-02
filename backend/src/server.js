const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");
const { connectDB } = require("./config/db");

/* ── App setup ──────────────────────────────────────────────────────── */
const app = express();
app.set("trust proxy", 1);

/* ── Security middleware ─────────────────────────────────────────────── */
app.use(helmet({ contentSecurityPolicy: false }));
app.use(morgan("dev"));

/* ── Serve built frontend static assets BEFORE API CORS / rate limit ── */
const distDir = path.resolve(__dirname, "../../dist");
const distIndex = path.join(distDir, "index.html");
if (fs.existsSync(distIndex)) {
  app.use(express.static(distDir));
}

/* ── API CORS, JSON & Rate limiting ─────────────────────────────────── */
const allowedOrigins = (process.env.CLIENT_URL ?? "")
  .split(",")
  .map((s) => s.trim().replace(/\/$/, ""))
  .filter(Boolean);

app.use(
  "/api",
  cors({
    origin: (origin, cb) => {
      if (
        !origin ||
        allowedOrigins.length === 0 ||
        allowedOrigins.includes(origin) ||
        origin.startsWith("http://localhost:")
      ) {
        return cb(null, true);
      }
      return cb(null, false);
    },
    credentials: true,
  }),
);
app.use("/api", express.json({ limit: "2mb" }));

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api", limiter);

/* ── API Routes ──────────────────────────────────────────────────────── */
app.use("/api/auth", require("./routes/auth"));
app.use("/api/blogs", require("./routes/blogs"));
app.use("/api/success-stories", require("./routes/stories"));
app.use("/api/contact", require("./routes/contact"));

/* ── Health check ────────────────────────────────────────────────────── */
app.get("/api/health", (_req, res) => res.json({ ok: true }));

/* ── API 404 ─────────────────────────────────────────────────────────── */
app.use("/api", (_req, res) => res.status(404).json({ message: "Not found" }));

/* ── Frontend SPA fallback ───────────────────────────────────────────── */
if (fs.existsSync(distIndex)) {
  app.get("*", (_req, res) => res.sendFile(distIndex));
} else {
  app.use((_req, res) => res.status(404).json({ message: "Not found" }));
}

/* ── Error handler ───────────────────────────────────────────────────── */
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status ?? 500).json({ message: err.message ?? "Server error" });
});

/* ── Boot ────────────────────────────────────────────────────────────── */
const PORT = process.env.PORT || 5000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`\n✅ Cilantra server running on port ${PORT}`);
  console.log(`   CORS: ${process.env.CLIENT_URL || "http://localhost:5173"}\n`);
});

connectDB().catch((error) => {
  console.error("❌ Failed to connect to MongoDB:", error);
});
