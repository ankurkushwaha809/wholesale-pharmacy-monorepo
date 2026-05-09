/**
 * Twilio SMS Service - Send OTP via SMS
 * Requires: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER in .env
 * @returns {Promise<{ success: boolean, sid?: string, error?: string }>}
 */
export const sendOtpSms = async (phone, otp) => {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_PHONE_NUMBER;

  if (!accountSid || !authToken || !fromNumber) {
    return { success: false, error: "Twilio credentials not configured" };
  }

  try {
    const twilio = (await import("twilio")).default;
    const client = twilio(accountSid, authToken);
    const to = phone.startsWith("+")
      ? phone
      : `+91${phone.replace(/\D/g, "")}`;
    const message = await client.messages.create({
      body: `Your verification code is: ${otp}. Valid for 5 minutes.`,
      from: fromNumber,
      to,
    });
    return { success: true, sid: message.sid };
  } catch (err) {
    return { success: false, error: err.message };
  }
};

/**
 * Fetch Twilio Account Balance
 */
export const getTwilioAccountInfo = async () => {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;

  if (!accountSid || !authToken) {
    throw new Error("Twilio credentials not configured");
  }

  try {
    const twilio = (await import("twilio")).default;
    const client = twilio(accountSid, authToken);
    const balance = await client.balance.fetch();
    return {
      balance: balance.balance,
      currency: balance.currency,
      accountSid: balance.accountSid,
    };
  } catch (err) {
    throw new Error(err.message);
  }
};

/**
 * Fetch Twilio SMS Logs
 */
export const getTwilioSmsLogs = async (limit = 20) => {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;

  try {
    const twilio = (await import("twilio")).default;
    const client = twilio(accountSid, authToken);
    const messages = await client.messages.list({ limit });
    return messages.map((m) => ({
      sid: m.sid,
      from: m.from,
      to: m.to,
      body: m.body,
      status: m.status,
      dateSent: m.dateSent,
      price: m.price,
      direction: m.direction,
    }));
  } catch (err) {
    throw new Error(err.message);
  }
};

/**
 * Fetch Twilio Call Logs
 */
export const getTwilioCallLogs = async (limit = 20) => {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;

  try {
    const twilio = (await import("twilio")).default;
    const client = twilio(accountSid, authToken);
    const calls = await client.calls.list({ limit });
    return calls.map((c) => ({
      sid: c.sid,
      from: c.from,
      to: c.to,
      status: c.status,
      startTime: c.startTime,
      endTime: c.endTime,
      duration: c.duration,
      price: c.price,
      direction: c.direction,
    }));
  } catch (err) {
    throw new Error(err.message);
  }
};

/**
 * Fetch Twilio Usage Records (This Month)
 */
export const getTwilioUsage = async () => {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;

  try {
    const twilio = (await import("twilio")).default;
    const client = twilio(accountSid, authToken);
    const records = await client.usage.records.thisMonth.list({ limit: 10 });
    return records.map((r) => ({
      category: r.category,
      description: r.description,
      usage: r.usage,
      usageUnit: r.usageUnit,
      price: r.price,
      priceUnit: r.priceUnit,
    }));
  } catch (err) {
    throw new Error(err.message);
  }
};
