/**
 * memory.js — Memoria de conversaciones por número de teléfono
 *
 * Guarda el historial de cada chat en RAM.
 * En producción puedes reemplazar esto por Redis o una base de datos.
 */

const MAX_MESSAGES   = 20;   // máximo de mensajes por conversación
const TTL_MS         = 60 * 60 * 1000; // 1 hora de inactividad limpia la sesión

const conversations  = new Map(); // phone -> { messages, lastActivity, data }

/**
 * Obtiene o crea una sesión para un número de teléfono.
 */
function getSession(phone) {
  if (!conversations.has(phone)) {
    conversations.set(phone, {
      messages:     [],      // historial para Claude [{ role, content }]
      lastActivity: Date.now(),
      data: {                // datos recopilados del cliente
        nombre:    null,
        correo:    null,
        interes:   null,     // tipo de seguro que busca
        empresa:   null,
        escalado:  false,    // ¿ya fue derivado a un asesor?
      }
    });
  }
  const session = conversations.get(phone);
  session.lastActivity = Date.now();
  return session;
}

/**
 * Agrega un mensaje al historial de la sesión.
 */
function addMessage(phone, role, content) {
  const session = getSession(phone);
  session.messages.push({ role, content });

  // Mantener el historial acotado (conserva los últimos MAX_MESSAGES)
  if (session.messages.length > MAX_MESSAGES) {
    session.messages = session.messages.slice(-MAX_MESSAGES);
  }
}

/**
 * Devuelve los mensajes de la sesión.
 */
function getMessages(phone) {
  return getSession(phone).messages;
}

/**
 * Actualiza datos del cliente detectados en la conversación.
 */
function updateData(phone, updates) {
  const session = getSession(phone);
  Object.assign(session.data, updates);
}

/**
 * Devuelve los datos recopilados del cliente.
 */
function getData(phone) {
  return getSession(phone).data;
}

/**
 * Limpia sesiones inactivas (llamar periódicamente).
 */
function cleanupExpired() {
  const now = Date.now();
  for (const [phone, session] of conversations.entries()) {
    if (now - session.lastActivity > TTL_MS) {
      conversations.delete(phone);
    }
  }
}

// Limpieza automática cada 30 minutos
setInterval(cleanupExpired, 30 * 60 * 1000);

module.exports = { getSession, addMessage, getMessages, updateData, getData };
