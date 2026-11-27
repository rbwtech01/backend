import mongoose from "mongoose";

const categoryLimitSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      required: true,
      trim: true
    },
    limit: {
      type: Number,
      required: true,
      min: 0.01
    }
  },
  { _id: false }
);

const budgetSchema = new mongoose.Schema(
  {
    month: {
      type: String,
      required: true,
      match: /^\d{4}-(0[1-9]|1[0-2])$/,
      unique: true
    },
    monthlyLimit: {
      type: Number,
      required: true,
      min: 0.01
    },
    categoryLimits: {
      type: [categoryLimitSchema],
      default: []
    }
  },
  {
    timestamps: true
  }
);

const Budget = mongoose.model("Budget", budgetSchema);

export default Budget;
