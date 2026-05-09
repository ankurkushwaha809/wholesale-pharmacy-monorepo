import * as twilioService from "../utils/smsService.js";

/**
 * Get Twilio Account Overview (Balance + Summary)
 */
export const getAccountOverview = async (req, res) => {
  try {
    const accountInfo = await twilioService.getTwilioAccountInfo();
    const usage = await twilioService.getTwilioUsage();
    
    res.json({
      success: true,
      data: {
        account: accountInfo,
        usage: usage
      }
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message || "Failed to fetch Twilio account overview"
    });
  }
};

/**
 * Get Twilio SMS Logs
 */
export const getSmsLogs = async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 20;
    const logs = await twilioService.getTwilioSmsLogs(limit);
    res.json({
      success: true,
      data: logs
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message || "Failed to fetch SMS logs"
    });
  }
};

/**
 * Get Twilio Call Logs
 */
export const getCallLogs = async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 20;
    const logs = await twilioService.getTwilioCallLogs(limit);
    res.json({
      success: true,
      data: logs
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message || "Failed to fetch Call logs"
    });
  }
};
