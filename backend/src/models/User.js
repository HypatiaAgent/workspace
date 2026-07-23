const mongoose = require("mongoose");

// System-level model — lives in the one bootstrap connection (MONGO_URI),
// NOT per-user. This is the registry that tells the backend which isolated
// database each user's Agents/Tasks/Knowledge Base/Leads/Integrations live in.
const UserSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    role: { type: String, enum: ["admin", "user"], default: "user" },
    active: { type: Boolean, default: true }, // admin can deactivate; inactive users can't request OTP

    // Assigned on first successful login (see routes/auth.js /verify-otp).
    // This is the actual per-user isolation mechanism: a unique database
    // name within the one shared Mongo connection.
    dbName: { type: String, default: null },

    otpHash: { type: String, default: null },
    otpExpiresAt: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null }
  },
  { timestamps: true }
);

module.exports = mongoose.model("User", UserSchema);
