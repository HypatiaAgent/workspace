const mongoose = require("mongoose");

// Matches Frycold's actual onboarding funnel, not a generic CRM funnel.
const LEAD_STATES = [
  "SUSPECT",
  "PROSPECT",
  "RESEARCHING",
  "EXPLAINING",
  "STORE_CREATED",
  "KYC_SUBMITTED",
  "KYC_APPROVED",
  "PAYMENT_PENDING",
  "PAYMENT_APPROVED",
  "GIG_CREATED",
  "DEAL_ACTIVE",
  "LOST"
];

const CATEGORIES = [
  "freelancer_onsite",
  "freelancer_remote",
  "booking",
  "brand_partner",
  "sourcing_manufacturer",
  "distributor_retailer"
];

const REFERRER_TYPES = ["college_student", "hardware_store", "retailer", "other", "none"];

const LeadSchema = new mongoose.Schema(
  {
    company: { type: String, required: true },
    category: { type: String, enum: CATEGORIES, required: true },
    vertical: { type: String, default: "" },

    contact: {
      name: { type: String, default: "" },
      email: { type: String, default: "" },
      phone: { type: String, default: "" }
    },

    status: { type: String, enum: LEAD_STATES, default: "SUSPECT" },
    assignedAgentId: { type: mongoose.Schema.Types.ObjectId, ref: "Agent", default: null },

    referrer: {
      name: { type: String, default: "" },
      type: { type: String, enum: REFERRER_TYPES, default: "none" },
      phone: { type: String, default: "" },
      commissionAmount: { type: Number, default: 0 },
      commissionPaid: { type: Boolean, default: false }
    },

    onboarding: {
      plan: { type: String, enum: ["promo_14usd", "standard_21usd", "yearly_99inr"], default: "promo_14usd" },
      feeAmount: { type: Number, default: 0 },
      feePaid: { type: Boolean, default: false },
      feeApprovedBy: { type: String, default: null },
      feeApprovedAt: { type: Date, default: null }
    },

    conversation: [
      {
        from: { type: String, enum: ["agent", "lead", "human"], required: true },
        message: { type: String, required: true },
        at: { type: Date, default: Date.now }
      }
    ],

    revenue: { type: Number, default: 0 },
    notes: { type: String, default: "" }
  },
  { timestamps: true }
);

module.exports = { LeadSchema, LEAD_STATES, CATEGORIES, REFERRER_TYPES };
