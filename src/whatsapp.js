/**
 * whatsapp.js — Funciones para la WhatsApp Cloud API de Meta
 */

const axios = require('axios');

const BASE_URL = 'https://graph.facebook.com/v19.0';
const PHONE_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;
const TOKEN    = process.env.WHATSAPP_TOKEN;

/**
 * Envía un mensaje de texto simple a un número de WhatsApp.
 */
async function sendText(to, text) {
  // WhatsApp limita mensajes a ~4096 caracteres; si es más largo, dividir.
  const chunks = splitMessage(text, 4000);
  for (const chunk of chunks) {
    await _post({
      messaging_product: 'whatsapp',
      recipient_type:    'individual',
      to,
      type:              'text',
      text: { preview_url: false, body: chunk },
    });
    if (chunks.length > 1) await sleep(600); // evitar rate-limit
  }
}

/**
 * Envía un mensaje de texto con botones (máximo 3 botones).
 */
async function sendButtons(to, bodyText, buttons) {
  // buttons = [{ id: 'btn_1', title: 'Opción 1' }, ...]
  await _post({
    messaging_product: 'whatsapp',
    recipient_type:    'individual',
    to,
    type:              'interactive',
    interactive: {
      type: 'button',
      body: { text: bodyText },
      action: {
        buttons: buttons.map(b => ({
          type:  'reply',
          reply: { id: b.id, title: b.title.substring(0, 20) }, // max 20 chars
        })),
      },
    },
  });
}

/**
 * Envía una lista de opciones (menú).
 */
async function sendList(to, headerText, bodyText, buttonLabel, sections) {
  await _post({
    messaging_product: 'whatsapp',
    recipient_type:    'individual',
    to,
    type:              'interactive',
    interactive: {
      type:   'list',
      header: { type: 'text', text: headerText },
      body:   { text: bodyText },
      action: {
        button: buttonLabel,
        sections,
      },
    },
  });
}

/**
 * Marca un mensaje como "leído" (doble check azul).
 */
async function markAsRead(messageId) {
  await _post({
    messaging_product: 'whatsapp',
    status:            'read',
    message_id:        messageId,
  });
}

// ── Interno ────────────────────────────────────────────────────────────────

async function _post(payload) {
  try {
    const resp = await axios.post(
      `${BASE_URL}/${PHONE_ID}/messages`,
      payload,
      {
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          'Content-Type': 'application/json',
        },
      }
    );
    return resp.data;
  } catch (err) {
    const detail = err.response?.data || err.message;
    console.error('[WhatsApp API Error]', JSON.stringify(detail, null, 2));
    throw err;
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Divide un texto largo en fragmentos sin cortar palabras.
 */
function splitMessage(text, maxLen) {
  if (text.length <= maxLen) return [text];
  const parts = [];
  while (text.length > 0) {
    if (text.length <= maxLen) { parts.push(text); break; }
    let cut = text.lastIndexOf('\n', maxLen);
    if (cut < maxLen * 0.5) cut = text.lastIndexOf(' ', maxLen);
    if (cut < 1) cut = maxLen;
    parts.push(text.slice(0, cut).trim());
    text = text.slice(cut).trim();
  }
  return parts;
}

module.exports = { sendText, sendButtons, sendList, markAsRead };
