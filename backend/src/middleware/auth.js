const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { getUserModels } = require("../config/userModels");

function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Missing bearer token" });

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

/**
 * Loads the signed-in user's record and attaches their isolated per-user
 * models to req.db. Must run after requireAuth. Blocks with a clear error
 * if the user hasn't finished first-login setup yet (no dbName assigned) —
 * the frontend should route them to the setup screen in that case.
 */
async function attachUserDb(req, res, next) {
  try {
    const user = await User.findOne({ email: req.user.email });
    if (!user || !user.active) return res.status(403).json({ error: "Account not found or deactivated" });
    if (!user.dbName) {
      return res.status(409).json({ error: "SETUP_REQUIRED", message: "Finish first-login setup before using this." });
    }
    req.currentUser = user;
    req.db = getUserModels(user.dbName);
    next();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

/** Gate for admin-only routes (Models, Admin panel). Must run after requireAuth. */
async function requireAdmin(req, res, next) {
  const user = await User.findOne({ email: req.user.email });
  if (!user || user.role !== "admin") return res.status(403).json({ error: "Admin only" });
  req.currentUser = user;
  next();
}

module.exports = { requireAuth, attachUserDb, requireAdmin };
