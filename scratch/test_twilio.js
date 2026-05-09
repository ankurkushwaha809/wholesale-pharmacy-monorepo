import dotenv from 'dotenv';
import twilio from 'twilio';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '../backend/.env') });

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;

async function testTwilio() {
  console.log("Testing Twilio with SID:", accountSid);
  try {
    const client = twilio(accountSid, authToken);
    
    console.log("Fetching Balance...");
    try {
      const balance = await client.balance.fetch();
      console.log("Balance:", balance.balance, balance.currency);
    } catch (e) {
      console.log("Balance API Error:", e.message);
    }

    console.log("Fetching SMS Logs...");
    const messages = await client.messages.list({ limit: 5 });
    console.log("SMS Count:", messages.length);
    messages.forEach(m => console.log(`- ${m.to}: ${m.status}`));

    console.log("Fetching Call Logs...");
    const calls = await client.calls.list({ limit: 5 });
    console.log("Calls Count:", calls.length);

    console.log("Fetching Usage...");
    const usage = await client.usage.records.thisMonth.list({ limit: 5 });
    console.log("Usage Records:", usage.length);

  } catch (err) {
    console.error("General Error:", err.message);
  }
}

testTwilio();
