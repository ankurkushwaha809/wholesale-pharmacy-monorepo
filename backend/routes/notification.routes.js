import express from "express";
import User from "../model/User.js";
import auth from "../middleware/auth.js";

const router = express.Router();

// Mark all notifications as read for the current user
router.post("/mark-all-read", auth, async (req, res) => {
  try {
    // Store the current timestamp as the last seen notification time
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { notificationLastSeenAt: Date.now() } },
      { new: true }
    );
    res.json({ success: true, notificationLastSeenAt: user.notificationLastSeenAt });
  } catch (err) {
    res.status(500).json({ success: false, message: "Failed to mark notifications as read." });
  }
});

export default router;
