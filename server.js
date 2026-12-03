require('dotenv').config();
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.ico': 'image/x-icon'
};

// Fast2SMS: no phone number purchase needed, works with Indian 10-digit
// mobile numbers, and new accounts get free welcome credit for testing.
// Note: sending is only unlocked after a one-time ₹100+ wallet top-up.
// https://www.fast2sms.com — grab your key from the "Dev API" section.
const { FAST2SMS_API_KEY } = process.env;

if (!FAST2SMS_API_KEY) {
    console.warn('⚠️  FAST2SMS_API_KEY missing — SMS contacts will fail until .env is configured.');
}

/**
 * Sends one SMS via Fast2SMS's "Quick SMS" route (route=q), which needs no
 * DLT registration — good for testing / hackathon demos. `number` must be
 * a bare 10-digit Indian mobile number (no +91, no spaces).
 */
async function sendFast2Sms(number, message) {
    const params = new URLSearchParams({
        authorization: FAST2SMS_API_KEY,
        route: 'q',
        message,
        language: 'english',
        flash: '0',
        numbers: number
    });
    const res = await fetch(`https://www.fast2sms.com/dev/bulkV2?${params.toString()}`, {
        method: 'GET'
    });
    const data = await res.json();
    if (!data.return) {
        throw new Error(Array.isArray(data.message) ? data.message.join(', ') : (data.message || 'Fast2SMS send failed'));
    }
    return data.request_id;
}

// Strips +91, spaces, dashes etc. down to the bare 10-digit number Fast2SMS expects.
function toIndianMobile(phone) {
    const digits = String(phone).replace(/\D/g, '');
    return digits.length > 10 ? digits.slice(-10) : digits;
}

// --- Twilio WhatsApp trial: your account requires a pre-approved Content
// Template (ContentSid) for every outbound message — free-form Body text
// is rejected. We reuse the built-in "Appointment Reminders" template and
// repurpose its two variables to carry the alert reason and location.
const {
    TWILIO_ACCOUNT_SID,
    TWILIO_AUTH_TOKEN,
    TWILIO_WHATSAPP_FROM, // e.g. whatsapp:+17372508034 — YOUR account's trial number, shown in the Twilio console
    TWILIO_CONTENT_SID    // e.g. HXfe5ab5f00277942d4d4200328b4d403c — from the console's API tab
} = process.env;

const twilioConfigured = !!(TWILIO_ACCOUNT_SID && TWILIO_AUTH_TOKEN && TWILIO_WHATSAPP_FROM && TWILIO_CONTENT_SID);
if (!twilioConfigured) {
    console.warn('⚠️  Twilio WhatsApp env vars missing — WhatsApp contacts will fail until .env is configured.');
}

// Converts a phone to E.164 for WhatsApp. Strips everything but digits and
// a leading "+", so "+1 (555) 234-8901" becomes "+15552348901". If there's
// no "+", assumes a bare 10-digit Indian mobile and adds +91.
function toE164(phone) {
    const raw = String(phone).trim();
    if (raw.startsWith('+')) {
        return '+' + raw.slice(1).replace(/\D/g, '');
    }
    const digits = raw.replace(/\D/g, '');
    return `+91${digits.slice(-10)}`;
}

async function sendTwilioWhatsApp(phone, reason, mapsLink) {
    const auth = Buffer.from(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`).toString('base64');
    const body = new URLSearchParams({
        From: TWILIO_WHATSAPP_FROM,
        To: `whatsapp:${toE164(phone)}`,
        ContentSid: TWILIO_CONTENT_SID,
        // The "Appointment Reminders" template reads roughly:
        // "Reminder: Appt {{1}} {{2}}. Reply C to confirm message from Twilio."
        // We repurpose {{1}} for the alert reason and {{2}} for the maps link.
        ContentVariables: JSON.stringify({
            '1': reason ? `SafeVoice Alert: ${reason}` : 'SafeVoice Alert: distress detected',
            '2': mapsLink
        })
    });
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Messages.json`, {
        method: 'POST',
        headers: {
            'Authorization': `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded'
        },
        body
    });
    const data = await res.json();
    if (!res.ok) {
        throw new Error(data.message || 'Twilio WhatsApp send failed');
    }
    return data.sid;
}

// Basic per-contact cooldown so a bug (or abuse) can't spam real phones
const lastDispatchAt = new Map();
const COOLDOWN_MS = 15000;

function sendJson(res, statusCode, obj) {
    const body = JSON.stringify(obj);
    res.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS'
    });
    res.end(body);
}

async function handleDispatch(req, res) {
    if (!FAST2SMS_API_KEY && !twilioConfigured) {
        return sendJson(res, 500, { error: 'Neither Fast2SMS nor Twilio WhatsApp is configured on the server (.env missing).' });
    }

    let raw = '';
    req.on('data', chunk => { raw += chunk; });
    req.on('end', async () => {
        let payload;
        try {
            payload = JSON.parse(raw || '{}');
        } catch {
            return sendJson(res, 400, { error: 'Invalid JSON body.' });
        }

        const { reason, coords, contacts } = payload;

        if (!Array.isArray(contacts) || contacts.length === 0) {
            return sendJson(res, 400, { error: 'No contacts supplied.' });
        }
        if (!coords || typeof coords.lat !== 'number' || typeof coords.lng !== 'number') {
            return sendJson(res, 400, { error: 'Missing or invalid coords.' });
        }

        const mapsLink = `https://maps.google.com/?q=${coords.lat},${coords.lng}`;
        const body = `SafeVoice Alert: possible distress detected${reason ? ` (${reason})` : ''}. Live location: ${mapsLink}`;

        const results = [];
        for (const contact of contacts) {
            if (!contact.phone) continue;

            const now = Date.now();
            const last = lastDispatchAt.get(contact.phone) || 0;
            if (now - last < COOLDOWN_MS) {
                results.push({ contact: contact.name, status: 'skipped_cooldown' });
                continue;
            }

            // Prefer WhatsApp (via Twilio) if the contact has it as a channel
            // and Twilio is configured; otherwise fall back to Fast2SMS SMS.
            const wantsWhatsApp = Array.isArray(contact.channels) && contact.channels.includes('WhatsApp');
            const useWhatsApp = wantsWhatsApp && twilioConfigured;

            try {
                if (useWhatsApp) {
                    const sid = await sendTwilioWhatsApp(contact.phone, reason, mapsLink);
                    lastDispatchAt.set(contact.phone, now);
                    results.push({ contact: contact.name, channel: 'whatsapp', status: 'sent', sid });
                } else if (FAST2SMS_API_KEY) {
                    const requestId = await sendFast2Sms(toIndianMobile(contact.phone), body);
                    lastDispatchAt.set(contact.phone, now);
                    results.push({ contact: contact.name, channel: 'sms', status: 'sent', requestId });
                } else {
                    results.push({ contact: contact.name, status: 'failed', error: 'No configured channel available for this contact.' });
                }
            } catch (err) {
                results.push({ contact: contact.name, channel: useWhatsApp ? 'whatsapp' : 'sms', status: 'failed', error: err.message });
            }
        }

        sendJson(res, 200, { ok: true, results });
    });
}

const server = http.createServer((req, res) => {
    // CORS preflight + the real dispatch endpoint, handled before static file logic
    if (req.url === '/api/dispatch' && req.method === 'OPTIONS') {
        return sendJson(res, 204, {});
    }
    if (req.url === '/api/dispatch' && req.method === 'POST') {
        return handleDispatch(req, res);
    }
    if (req.url === '/api/health') {
        return sendJson(res, 200, { ok: true });
    }

    let filePath = path.join(__dirname, req.url === '/' ? 'index.html' : req.url);
    
    // Normalize path to prevent directory traversal
    filePath = path.normalize(filePath);
    if (!filePath.startsWith(__dirname)) {
        res.writeHead(403);
        res.end('Access Denied');
        return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    fs.readFile(filePath, (err, content) => {
        if (err) {
            if (err.code === 'ENOENT') {
                res.writeHead(404, { 'Content-Type': 'text/plain' });
                res.end('404 Not Found');
            } else {
                res.writeHead(500, { 'Content-Type': 'text/plain' });
                res.end(`Server Error: ${err.code}`);
            }
        } else {
            res.writeHead(200, { 'Content-Type': contentType });
            res.end(content);
        }
    });
});

server.listen(PORT, () => {
    console.log(`=======================================================`);
    console.log(`🛡️ SafeVoice Sentinel Local Server Running!`);
    console.log(`📡 URL: http://localhost:${PORT}`);
    console.log(`🎙️ Web Audio API & Web Speech API active on localhost`);
    console.log(`=======================================================`);
});