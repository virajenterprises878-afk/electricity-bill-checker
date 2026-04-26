import { Router } from "express";
import healthRouter from "./health.js";
import electricityRouter from "./electricity.js";

const router = Router();

router.use(healthRouter);
router.use(electricityRouter);

export default router;
