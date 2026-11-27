import Budget from "../models/budgetModel.js";
import Category from "../models/categoryModel.js";

const isValidMonth = month =>
  typeof month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(month);

const handleError = (res, error) => {
  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "A budget for this month already exists"
    });
  }

  if (error.name === "ValidationError") {
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }

  return res.status(500).json({
    success: false,
    message: error.message
  });
};

export const getBudget = async (req, res) => {
  try {
    const { month } = req.query;
    if (!isValidMonth(month)) {
      return res.status(400).json({
        success: false,
        message: "Month must use YYYY-MM format"
      });
    }

    const budget = await Budget.findOne({ month }).lean();
    return res.status(200).json({
      success: true,
      data: budget || { month, monthlyLimit: 0, categoryLimits: [] }
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export const saveBudget = async (req, res) => {
  try {
    const { month } = req.params;
    const monthlyLimit = Number(req.body?.monthlyLimit);
    const categoryLimits = req.body?.categoryLimits;

    if (!isValidMonth(month)) {
      return res.status(400).json({
        success: false,
        message: "Month must use YYYY-MM format"
      });
    }

    if (!Number.isFinite(monthlyLimit) || monthlyLimit <= 0) {
      return res.status(400).json({
        success: false,
        message: "Monthly limit must be greater than zero"
      });
    }

    if (!Array.isArray(categoryLimits)) {
      return res.status(400).json({
        success: false,
        message: "Category limits must be an array"
      });
    }

    const normalizedLimits = categoryLimits.map(item => ({
      category: typeof item?.category === "string" ? item.category.trim() : "",
      limit: Number(item?.limit)
    }));
    if (normalizedLimits.some(item =>
      !item.category || item.category.length > 50 ||
      !Number.isFinite(item.limit) || item.limit <= 0
    )) {
      return res.status(400).json({
        success: false,
        message: "Each category needs a name and a limit greater than zero"
      });
    }

    const categoryKeys = normalizedLimits.map(item => item.category.toLocaleLowerCase());
    if (new Set(categoryKeys).size !== categoryKeys.length) {
      return res.status(400).json({
        success: false,
        message: "Category limits must not contain duplicate categories"
      });
    }

    const existingCategories = await Category.find(
      { name: { $in: normalizedLimits.map(item => item.category) } },
      { name: 1 }
    ).lean();
    const existingNames = new Set(existingCategories.map(category => category.name));
    if (normalizedLimits.some(item => !existingNames.has(item.category))) {
      return res.status(400).json({
        success: false,
        message: "A budget references a category that no longer exists"
      });
    }

    const budget = await Budget.findOneAndUpdate(
      { month },
      { $set: { month, monthlyLimit, categoryLimits: normalizedLimits } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );

    return res.status(200).json({
      success: true,
      message: "Budget saved successfully",
      data: budget
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export const deleteBudget = async (req, res) => {
  try {
    const { month } = req.params;
    if (!isValidMonth(month)) {
      return res.status(400).json({
        success: false,
        message: "Month must use YYYY-MM format"
      });
    }

    const budget = await Budget.findOneAndDelete({ month });
    if (!budget) {
      return res.status(404).json({
        success: false,
        message: "Budget not found"
      });
    }

    return res.status(200).json({
      success: true,
      message: "Budget deleted successfully",
      data: { month }
    });
  } catch (error) {
    return handleError(res, error);
  }
};
