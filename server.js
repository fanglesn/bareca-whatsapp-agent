/**
 * server.js — Servidor principal del Agente WhatsApp de Bareca
 *
 * Recibe webhooks de Meta, procesa mensajes con Claude
 * y responde automáticamente al cliente.
 */

require('dotenv').config();
const express    = require('express');
const { processMessage } = require('./src/agent');
const { sendText, sendButtons, markAsRead } = require('./src/whatsapp');
const { getData, updateData } = require('./src/memory');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// ── HEALTH CHECK ───────────────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Bareca WhatsApp Agent',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
  });
});

// ── VERIFICACIÓN DEL WEBHOOK (Meta) ───────────────────────────────────────
// Meta llama a GET /webhook cuando configuras el webhook en el panel de desarrolladores.
app.get('/webhook', (req, res) => {
  const mode      = req.query['hub.mode'];
  const token     = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === process.env.WEBHOOK_VERIFY_TOKEN) {
    console.log('[Webhook] Verificación exitosa ✅');
    return res.status(200).send(challenge);
  }
  console.warn('[Webhook] Verificación fallida ❌ — token incorrecto');
  res.sendStatus(403);
});

// ── RECEPCIÓN DE MENSAJES (Meta → tu servidor) ─────────────────────────────
app.post('/webhook', async (req, res) => {
  // Responder 200 inmediatamente para que Meta no reintente el envío
  res.sendStatus(200);

  try {
    const body = req.body;
    if (body.object !== 'whatsapp_business_account') return;

    for (const entry of body.entry || []) {
      for (const change of entry.changes || []) {
        const value    = change.value;
        const messages = value?.messages;
        if (!messages?.length) continue;

        for (const msg of messages) {
          await handleMessage(msg, value.metadata);
        }
      }
    }
  } catch (err) {
    console.error('[Webhook Error]', err.message, err.stack);
  }
});

// ── MANEJADOR DE MENSAJES ─────────────────────────────────────────────────
async function handleMessage(msg, metadata) {
  const phone     = msg.from;           // número del cliente (ej: 584141234567)
  const messageId = msg.id;

  // Solo procesar mensajes de texto por ahora
  let text = null;
  if (msg.type === 'text') {
    text = msg.text?.body?.trim();
  } else if (msg.type === 'button') {
    text = msg.button?.text?.trim();
  } else if (msg.type === 'interactive') {
    text = msg.interactive?.button_reply?.title || msg.interactive?.list_reply?.title;
  } else {
    // Audio, imagen, documento — responder con mensaje genérico
    await sendText(phone,
      '¡Hola! 👋 Por el momento solo puedo procesar mensajes de texto. ' +
      'Escríbeme tu consulta y con gusto te ayudo.'
    );
    return;
  }

  if (!text) return;

  // Marcar como leído
  try { await markAsRead(messageId); } catch (_) { /* ignorar errores de read receipt */ }

  console.log(`[Mensaje recibido] ${phone}: "${text.substring(0, 80)}"`);

  // Saludo inicial
  const data = getData(phone);
  if (isGreeting(text) && !data.nombre) {
    await sendText(phone,
      '¡Hola! 👋 Soy *Bárbara*, tu asistente virtual de *Bareca Seguros*.\n\n' +
      '¿En qué puedo ayudarte hoy? Puedo orientarte sobre:\n' +
      '- 🏥 Seguros de salud (HCM)\n' +
      '- 🚗 Seguros de vehículo\n' +
      '- 🏠 Seguros de hogar o negocio\n' +
      '- 💼 Seguros empresariales\n' +
      '- ✈️ Seguros de viaje y más\n\n' +
      'Solo cuéntame qué necesitas 😊'
    );
    return;
  }

  // Procesar con el agente IA
  let result;
  try {
    result = await processMessage(phone, text);
  } catch (err) {
    console.error('[Agent Error]', err.message);
    await sendText(phone,
      'Disculpa, tuve un inconveniente técnico momentáneo. ' +
      'Por favor escríbenos a *info@bareca.com.ve* o visita *bareca.com.ve*.'
    );
    return;
  }

  const { reply, shouldEscalate } = result;

  // Enviar respuesta del agente
  await sendText(phone, reply);

  // Si debe escalar a un asesor humano
  if (shouldEscalate && !data.escalado) {
    updateData(phone, { escalado: true });
    await sleep(800);
    await notifyAdvisor(phone, data, text);
    await sleep(500);
    await sendText(phone,
      '✅ Ya notifiqué a un asesor de Bareca con tu información. ' +
      `*${process.env.ASESOR_NOMBRE || 'Un asesor'}* te contactará pronto.\n\n` +
      '¿Hay algo más en lo que pueda ayudarte mientras tanto?'
    );
  }
}

// ── ESCALADO A ASESOR HUMANO ──────────────────────────────────────────────
async function notifyAdvisor(clientPhone, clientData, lastMessage) {
  const advisorPhone = process.env.ASESOR_WHATSAPP;
  if (!advisorPhone) return;

  const info = [
    '🔔 *Nueva derivación del Agente Bareca*',
    '',
    `📱 *Cliente:* +${clientPhone}`,
    clientData.nombre  ? `👤 *Nombre:* ${clientData.nombre}`   : null,
    clientData.correo  ? `📧 *Correo:* ${clientData.correo}`   : null,
    clientData.interes ? `🎯 *Interés:* ${clientData.interes}` : null,
    clientData.empresa ? `🏢 *Empresa:* ${clientData.empresa}` : null,
    '',
    `💬 *Último mensaje:* "${lastMessage.substring(0, 200)}"`,
    '',
    '👉 Respóndele directamente a su número de WhatsApp.',
  ].filter(l => l !== null).join('\n');

  try {
    await sendText(advisorPhone, info);
    console.log(`[Escalado] Notificación enviada al asesor ${advisorPhone}`);
  } catch (err) {
    console.error('[Escalado Error]', err.message);
  }
}

// ── HELPERS ───────────────────────────────────────────────────────────────
function isGreeting(text) {
  const greetings = ['hola', 'buenos días', 'buenas tardes', 'buenas noches',
                     'buen dia', 'buenas', 'hi', 'hey', 'hello', 'buenas!', 'hola!'];
  return greetings.some(g => text.toLowerCase().trim().startsWith(g));
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ── INICIAR SERVIDOR ──────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🤖 Bareca WhatsApp Agent corriendo en puerto ${PORT}`);
  console.log(`📡 Webhook URL: https://TU-DOMINIO/webhook`);
  console.log(`🔑 Verify Token: ${process.env.WEBHOOK_VERIFY_TOKEN || '(no configurado)'}\n`);
});
