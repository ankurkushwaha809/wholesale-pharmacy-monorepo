import mongoose from "mongoose";

/**
 * GeneralAuditLog Schema
 * Tracks delete actions for products, categories, and brands
 */
const generalAuditLogSchema = new mongoose.Schema(
  {
    entityType: {
      type: String,
      enum: ["product", "category", "brand"],
      required: true,
      index: true,
    },
    entityId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    entityName: {
      type: String,
      default: "",
    },
    action: {
      type: String,
      enum: ["delete"],
      default: "delete",
    },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    deletedByName: {
      type: String,
      default: "",
    },
    deletedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    details: {
      type: Object,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

const GeneralAuditLog = mongoose.model("GeneralAuditLog", generalAuditLogSchema);
export default GeneralAuditLog;
