// Describes every external connection a user can configure, and what
// credential fields each needs. These live per-user (inside each user's own
// isolated database) since email/AD setup is naturally per-account.
module.exports = [
  {
    key: "email",
    label: "Email (SMTP)",
    usedFor: "send_message (channel: email)",
    implemented: true, // real SMTP send via nodemailer
    fields: [
      { name: "host", label: "SMTP host" },
      { name: "port", label: "SMTP port", placeholder: "587" },
      { name: "user", label: "Username" },
      { name: "pass", label: "Password", secret: true },
      { name: "from", label: "From address" }
    ]
  },
  {
    key: "microsoft365",
    label: "Microsoft 365 / Azure AD (Graph API)",
    usedFor: "send_message (channel: microsoft365) — sends as a real mailbox via your organization's Azure AD app, no SMTP/basic auth involved",
    implemented: true, // real call to Microsoft Graph /sendMail using client-credentials OAuth
    fields: [
      { name: "tenantId", label: "Azure AD Tenant ID" },
      { name: "clientId", label: "App Registration Client ID" },
      { name: "clientSecret", label: "Client Secret", secret: true },
      { name: "senderUserPrincipalName", label: "Sender mailbox (e.g. sales@yourcompany.com)" }
    ]
  }
];
