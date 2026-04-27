import mongoose from "mongoose";

const notificationStateSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    lastSeenAt: { type: Date, default: null },
    dismissedIds: {
      type: [String],
      default: [],
      validate: {
        validator(ids) {
          return Array.isArray(ids) && ids.length <= 500;
        },
        message: "Too many dismissed notifications",
      },
    },
  },
  { timestamps: true },
);

const NotificationState = mongoose.model(
  "NotificationState",
  notificationStateSchema,
);

export default NotificationState;
