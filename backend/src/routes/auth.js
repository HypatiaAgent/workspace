const express = require("express");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { generateOtp, hashOtp } = require("../utils/otp");
const { suggestDbName, getUserModels } = require("../config/userModels");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

// POST /api/auth/request-otp { email }
// Invite-only: the very first user ever to sign up becomes admin
// automatically (bootstrapping the system). Everyone after that must
// already exist as an active User record — created by an admin on the
// Admin panel — or this is rejected.
router.post("/request-otp", async (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  if (!email) return res.status(400).json({ error: "email is required" });

  const userCount = await User.countDocuments();
  let user = await User.findOne({ email });

  if (!user) {
    if (userCount === 0) {
      user = new User({ email, role: "admin", active: true });
    } else {
      return res.status(403).json({ error: "This email hasn't been invited. Ask admin to add first." });
    }
  } else if (!user.active) {
    return res.status(403).json({ error: "This account has been deactivated." });
  }

  const otp = generateOtp();
  user.otpHash = hashOtp(otp);
  user.otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
  await user.save();

  const devMode = String(process.env.OTP_DEV_MODE || "true") === "true";
  if (devMode) {
    console.log(`[auth] OTP for ${email}: ${otp} (dev mode, expires in 10 min)`);
  } else {
    console.warn("[auth] OTP_DEV_MODE is false but no email/SMS provider is configured.");
  }

  res.json({ ok: true, message: devMode ? "OTP printed to backend logs (dev mode)" : "OTP sent" });
});

// POST /api/auth/verify-otp { email, otp }
router.post("/verify-otp", async (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  const otp = String(req.body.otp || "").trim();

  const user = await User.findOne({ email });
  if (!user || !user.otpHash || !user.otpExpiresAt) {
    return res.status(400).json({ error: "No OTP requested for this email" });
  }
  if (new Date() > user.otpExpiresAt) {
    return res.status(400).json({ error: "OTP expired, request a new one" });
  }
  if (hashOtp(otp) !== user.otpHash) {
    return res.status(400).json({ error: "Incorrect OTP" });
  }

  user.otpHash = null;
  user.otpExpiresAt = null;
  user.lastLoginAt = new Date();
  await user.save();

  const token = jwt.sign({ sub: user._id, email: user.email, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: "12h"
  });

  res.json({
    token,
    user: { email: user.email, role: user.role },
    needsSetup: !user.dbName,
    suggestedDbName: user.dbName || suggestDbName(user.email)
  });
});

// POST /api/auth/complete-setup { dbName, email/microsoft365 creds optional }
// First-login only: assigns this user's isolated database name. This is
// the one thing that's genuinely per-user-configurable — the Mongo
// connection itself (MONGO_URI) is a deploy-time setting, but which
// DATABASE within that connection belongs to this user is decided here.
router.post("/complete-setup", requireAuth, async (req, res) => {
  const user = await User.findOne({ email: req.user.email });
  if (!user) return res.status(404).json({ error: "User not found" });
  if (user.dbName) return res.status(400).json({ error: "Setup already completed for this account" });

  const dbName = String(req.body.dbName || "").trim() || suggestDbName(user.email);
  if (!/^[a-zA-Z0-9_]{3,60}$/.test(dbName)) {
    return res.status(400).json({ error: "Database name must be 3-60 characters, letters/numbers/underscore only" });
  }

  const clash = await User.findOne({ dbName });
  if (clash) return res.status(400).json({ error: "That database name is already in use — pick another." });

  user.dbName = dbName;
  await user.save();

  // Optional: set up an email/microsoft365 integration right away.
  const { integrationKey, credentials } = req.body;
  if (integrationKey && credentials) {
    const models = getUserModels(dbName);
    await models.Integration.findOneAndUpdate(
      { key: integrationKey },
      { $set: { credentials, enabled: true } },
      { upsert: true }
    );
  }

  res.json({ ok: true, dbName });
});

module.exports = router;
