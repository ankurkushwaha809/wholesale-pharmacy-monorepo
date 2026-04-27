import express from "express";
import { protect } from "../middleware/protect.js";
import { authorizeRoles } from "../middleware/authorize.js";
import NotificationState from "../model/NotificationState.js";

const router = express.Router();
const auth = [protect, authorizeRoles("user", "vendor", "agent")];

const cleanId = (value) => String(value || "").trim().slice(0, 160);

const cleanIds = (values) =>
  Array.from(
    new Set(
      (Array.isArray(values) ? values : [])
        .map(cleanId)
        .filter((value) => value.length > 0),
    ),
  ).slice(0, 100);

const statePayload = (state) => ({
  lastSeenAt: state?.lastSeenAt ? state.lastSeenAt.toISOString() : null,
  dismissedIds: Array.isArray(state?.dismissedIds) ? state.dismissedIds : [],
});

router.get("/state", ...auth, async (req, res) => {
  try {
    const state = await NotificationState.findOne({ user: req.user._id }).lean();
    res.json({ success: true, data: statePayload(state) });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to load notifications state" });
  }
});

router.put("/read", ...auth, async (req, res) => {
  try {
    const incoming = new Date(req.body?.timestamp || Date.now());
    const nextSeenAt = Number.isNaN(incoming.getTime()) ? new Date() : incoming;

    let state = await NotificationState.findOne({ user: req.user._id });
    if (!state) {
      state = await NotificationState.create({
        user: req.user._id,
        lastSeenAt: nextSeenAt,
        dismissedIds: [],
      });
      return res.json({ success: true, data: statePayload(state) });
    }

    if (!state.lastSeenAt || nextSeenAt > state.lastSeenAt) {
      state.lastSeenAt = nextSeenAt;
      await state.save();
    }

    res.json({ success: true, data: statePayload(state) });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to mark notifications read" });
  }
});

router.delete("/:id", ...auth, async (req, res) => {
  try {
    const id = cleanId(req.params.id);
    if (!id) {
      return res.status(400).json({ success: false, message: "Notification id is required" });
    }

    const state = await NotificationState.findOneAndUpdate(
      { user: req.user._id },
      { $addToSet: { dismissedIds: id } },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    );

    res.json({ success: true, data: statePayload(state) });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to delete notification" });
  }
});

router.post("/delete", ...auth, async (req, res) => {
  try {
    const ids = cleanIds(req.body?.ids);
    if (ids.length === 0) {
      return res.status(400).json({ success: false, message: "Notification ids are required" });
    }

    const state = await NotificationState.findOneAndUpdate(
      { user: req.user._id },
      { $addToSet: { dismissedIds: { $each: ids } } },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    );

    res.json({ success: true, data: statePayload(state) });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to delete notifications" });
  }
});

export default router;
