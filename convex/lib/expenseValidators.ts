import { v } from "convex/values";

export const currencyValidator = v.union(
  v.literal("EUR"),
  v.literal("CAD"),
  v.literal("USD"),
  v.literal("CHF"),
  v.literal("GBP"),
);

export const splitModeValidator = v.union(
  v.literal("equal"),
  v.literal("percentage"),
);

export const expenseKindValidator = v.union(
  v.literal("expense"),
  v.literal("settlement"),
);

export const sharePercentageValidator = v.object({
  userId: v.id("users"),
  percentage: v.number(),
});

export const expenseSplitValidator = v.object({
  userId: v.id("users"),
  amountMinor: v.number(),
  percentage: v.number(),
});
