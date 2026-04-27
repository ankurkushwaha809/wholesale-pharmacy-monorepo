import mongoose from "mongoose";

const signupOtpQuotaSchema = new mongoose.Schema(
  {
    phone: {
      type: String,
      required: true,
      trim: true,
      index: true,
      unique: true,
    },
    quotaDate: {
      type: String,
      default: "",
      trim: true,
      index: true,
    },
    sendCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastSentAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

const SignupOtpQuota = mongoose.model("SignupOtpQuota", signupOtpQuotaSchema);
export default SignupOtpQuota;
