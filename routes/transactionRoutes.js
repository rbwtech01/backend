
import express from "express";

import {
  createTransaction,
  getAllTransactions,
  getTransactionById,
  updateTransaction,
  deleteTransaction
} from "../controllers/transactionController.js";

const router = express.Router();

// CREATE transaction
router.post("/", createTransaction);

// GET all transactions
router.get("/", getAllTransactions);

// GET single transaction
router.get("/:id", getTransactionById);

// UPDATE transaction
router.put("/:id", updateTransaction);

// DELETE transaction
router.delete("/:id", deleteTransaction);

export default router;
