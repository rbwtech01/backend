import express from "express";
import {
  deleteBudget,
  getBudget,
  saveBudget
} from "../controllers/budgetController.js";

const router = express.Router();

router.get("/", getBudget);
router.put("/:month", saveBudget);
router.delete("/:month", deleteBudget);

export default router;
