import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import path from "node:path";
import { fileURLToPath } from "node:url";
import router from "./routes/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Frontend dist is at: <root>/bill-checker/dist
// This file lives at:  <root>/api-server/dist/index.js
// So relative path is: ../../bill-checker/dist
const STATIC_DIR = path.resolve(__dirname, "../../bill-checker/dist");

const app = express();

app.use(cors());
app.use(express.json());
app.use(cookieParser());

// API routes
app.use("/api", router);

// Serve React frontend (production)
app.use(express.static(STATIC_DIR));
app.get("*", (_req, res) => {
  res.sendFile(path.join(STATIC_DIR, "index.html"));
});

export default app;
