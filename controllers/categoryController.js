import mongoose from "mongoose";
import Category from "../models/categoryModel.js";
import Budget from "../models/budgetModel.js";
import Transaction from "../models/transactionModel.js";

const DEFAULT_CATEGORIES = [
  "Food",
  "Groceries",
  "Housing",
  "Transport",
  "Entertainment",
  "Shopping",
  "Health",
  "Salary",
  "Freelance",
  "Other income"
];

const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const getCategoryName = value =>
  typeof value === "string" ? value.trim() : "";

const isValidName = name => name.length > 0 && name.length <= 50;

const duplicateNameExists = (name, excludedId) =>
  Category.exists({
    name: { $regex: `^${escapeRegex(name)}$`, $options: "i" },
    ...(excludedId ? { _id: { $ne: excludedId } } : {})
  });

const handleError = (res, error) => {
  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "A category with this name already exists"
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

const ensureCategoriesExist = async () => {
  if (await Category.countDocuments() === 0) {
    await Category.insertMany(DEFAULT_CATEGORIES.map(name => ({ name })));
  }

  const transactionCategories = await Transaction.distinct("category", {
    category: { $type: "string", $ne: "" }
  });

  const existingCategories = await Category.find({}, { name: 1 }).lean();
  const existingNames = new Set(existingCategories.map(category => category.name));
  const missingCategories = transactionCategories
    .map(getCategoryName)
    .filter(name => name && !existingNames.has(name));

  if (missingCategories.length > 0) {
    await Category.insertMany(
      [...new Set(missingCategories)].map(name => ({ name }))
    );
  }
};

export const getAllCategories = async (req, res) => {
  try {
    await ensureCategoriesExist();

    const [categories, transactionCounts, budgetCounts] = await Promise.all([
      Category.find().sort({ name: 1 }).lean(),
      Transaction.aggregate([
        { $group: { _id: "$category", count: { $sum: 1 } } }
      ]),
      Budget.aggregate([
        { $unwind: "$categoryLimits" },
        { $group: { _id: "$categoryLimits.category", count: { $sum: 1 } } }
      ])
    ]);

    const countByName = new Map(
      transactionCounts.map(item => [item._id, item.count])
    );
    const budgetCountByName = new Map(
      budgetCounts.map(item => [item._id, item.count])
    );

    return res.status(200).json({
      success: true,
      data: categories.map(category => ({
        ...category,
        transactionCount: countByName.get(category.name) || 0,
        budgetCount: budgetCountByName.get(category.name) || 0
      }))
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export const createCategory = async (req, res) => {
  try {
    const name = getCategoryName(req.body?.name);
    if (!isValidName(name)) {
      return res.status(400).json({
        success: false,
        message: "Category name must be between 1 and 50 characters"
      });
    }

    if (await duplicateNameExists(name)) {
      return res.status(409).json({
        success: false,
        message: "A category with this name already exists"
      });
    }

    const category = await Category.create({ name });
    return res.status(201).json({
      success: true,
      message: "Category created successfully",
      data: { ...category.toObject(), transactionCount: 0, budgetCount: 0 }
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export const updateCategory = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid category id"
      });
    }

    const name = getCategoryName(req.body?.name);
    if (!isValidName(name)) {
      return res.status(400).json({
        success: false,
        message: "Category name must be between 1 and 50 characters"
      });
    }

    const category = await Category.findById(req.params.id);
    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found"
      });
    }

    if (await duplicateNameExists(name, category._id)) {
      return res.status(409).json({
        success: false,
        message: "A category with this name already exists"
      });
    }

    const previousName = category.name;
    category.name = name;
    await category.save();

    if (previousName !== name) {
      await Promise.all([
        Transaction.updateMany(
          { category: previousName },
          { $set: { category: name } }
        ),
        Budget.updateMany(
          { "categoryLimits.category": previousName },
          { $set: { "categoryLimits.$[budgetCategory].category": name } },
          { arrayFilters: [{ "budgetCategory.category": previousName }] }
        )
      ]);
    }

    const [transactionCount, budgetCount] = await Promise.all([
      Transaction.countDocuments({ category: name }),
      Budget.countDocuments({ "categoryLimits.category": name })
    ]);
    return res.status(200).json({
      success: true,
      message: "Category updated successfully",
      data: { ...category.toObject(), transactionCount, budgetCount }
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export const deleteCategory = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid category id"
      });
    }

    const category = await Category.findById(req.params.id);
    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found"
      });
    }

    const [hasTransactions, hasBudgets] = await Promise.all([
      Transaction.exists({ category: category.name }),
      Budget.exists({ "categoryLimits.category": category.name })
    ]);
    if (hasTransactions || hasBudgets) {
      return res.status(409).json({
        success: false,
        message: "This category can't be deleted because it has transactions or budgets"
      });
    }

    await category.deleteOne();
    return res.status(200).json({
      success: true,
      message: "Category deleted successfully",
      data: { _id: category._id }
    });
  } catch (error) {
    return handleError(res, error);
  }
};
