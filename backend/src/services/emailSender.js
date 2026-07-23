const axios = require("axios");
const nodemailer = require("nodemailer");

async function sendSmtp(IntegrationModel, { to, subject, content }) {
  const integration = await IntegrationModel.findOne({ key: "email" });
  if (!integration || !integration.enabled || !integration.isConfigured()) {
    return { success: false, error: `"email" (SMTP) is not connected. Add its credentials on the Integrations tab.` };
  }
  if (!to) return { success: false, error: "send_message via email requires parameters.to (recipient email address)." };

  const { host, port, user, pass, from } = integration.credentials;
  try {
    const transporter = nodemailer.createTransport({
      host,
      port: Number(port) || 587,
      secure: Number(port) === 465,
      auth: { user, pass }
    });
    const info = await transporter.sendMail({ from: from || user, to, subject: subject || "Message from Frycold", text: content });
    return { success: true, result: { channel: "email", to, messageId: info.messageId }, awaitingResponse: true };
  } catch (err) {
    return { success: false, error: `SMTP send failed: ${err.message}` };
  }
}

async function sendMicrosoft365(IntegrationModel, { to, subject, content }) {
  const integration = await IntegrationModel.findOne({ key: "microsoft365" });
  if (!integration || !integration.enabled || !integration.isConfigured()) {
    return { success: false, error: `"microsoft365" is not connected. Add its credentials on the Integrations tab.` };
  }
  if (!to) return { success: false, error: "send_message via microsoft365 requires parameters.to (recipient email address)." };

  const { tenantId, clientId, clientSecret, senderUserPrincipalName } = integration.credentials;
  try {
    const tokenRes = await axios.post(
      `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`,
      new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        scope: "https://graph.microsoft.com/.default",
        grant_type: "client_credentials"
      }),
      { headers: { "Content-Type": "application/x-www-form-urlencoded" }, timeout: 15000 }
    );
    const accessToken = tokenRes.data.access_token;

    await axios.post(
      `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(senderUserPrincipalName)}/sendMail`,
      {
        message: {
          subject: subject || "Message from Frycold",
          body: { contentType: "Text", content },
          toRecipients: [{ emailAddress: { address: to } }]
        },
        saveToSentItems: true
      },
      { headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, timeout: 15000 }
    );

    return { success: true, result: { channel: "microsoft365", to, from: senderUserPrincipalName }, awaitingResponse: true };
  } catch (err) {
    const msg = err.response?.data?.error?.message || err.message;
    return { success: false, error: `Microsoft Graph send failed: ${msg}` };
  }
}

module.exports = { sendSmtp, sendMicrosoft365 };
