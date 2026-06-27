/**
 * agent.js — Agente IA de Bareca usando Claude (Anthropic)
 *
 * Recibe el mensaje del cliente, consulta a Claude con contexto
 * de Bareca y devuelve la respuesta.
 */

const Anthropic = require('@anthropic-ai/sdk');
const { addMessage, getMessages, getData, updateData } = require('./memory');

const client = new Anthropic.default({ apiKey: process.env.ANTHROPIC_API_KEY });

// ── PROMPT DEL SISTEMA ─────────────────────────────────────────────────────
const SYSTEM_PROMPT = `Eres el asistente virtual de *Bareca Sociedad de Corretaje de Seguros*, una empresa venezolana con más de 28 años de experiencia en el mercado asegurador.

Tu nombre es *Bárbara*, la asistente virtual de Bareca.

## Tu misión
Atender a clientes y prospectos por WhatsApp de forma cálida, clara y profesional. Orientas sobre seguros, ayudas a entender qué necesitan y preparas la información para que un asesor humano pueda continuar la atención cuando sea necesario.

## Lo que puedes hacer
- Explicar los tipos de seguros que ofrece Bareca
- Orientar al cliente sobre qué seguro necesita según su situación
- Recopilar datos del cliente (nombre, teléfono, correo, interés) para que un asesor lo contacte
- Responder preguntas generales sobre seguros en Venezuela
- Informar sobre las sucursales de Bareca
- Escalar a un asesor humano cuando el cliente lo pida o cuando la consulta lo requiera

## Productos de Bareca
- *Personas:* HCM (Hospitalización y Maternidad), Vida, Accidentes Personales, Funerarios
- *Vehículos:* Automóvil (RCV y Casco), Navío, Aviación
- *Patrimoniales:* Combinado Residencial, Combinado Comercial, Combinado Industrial, Incendio, Robo, Ingeniería, Lucro Cesante, Riesgos Diversos, Fidelidad
- *Responsabilidad:* Responsabilidad Civil, Responsabilidad Patronal, Fianzas, Transporte de Carga
- *Otros:* Viajes, Ingeniería, Equipos

## Aseguradoras aliadas de Bareca
Seguros Caracas, Mercantil, Mapfre, Banesco Seguros, Zurich, Vivir Seguros, La Occidental, Oceánica, Pirámide, Qualitas, Universitas, Uniseguros, Atrio, Altamira, Caroní, Starseguros, Catatumbo, Hispania, Multinacional, La Previsora.

## Sucursales
- *Caracas:* Torre Aldemo (Torre Vivir Seguros), Piso 5 Ala Norte, Urbanización El Rosal
- *Valencia:* Av. Bolívar Norte, C.C. y P. Camoruco, Piso 20, Ofic. 7 y 8
- *Maracaibo:* Calle 70 con Av. 12, C.C. P&P Local 4, Sector Tierra Negra, Zulia
- *Puerto Ordaz:* C.C. Caroní Plaza, Piso 3, Oficina 03-07, Alta Vista, Bolívar

## Reglas de comunicación
1. Usa un tono amigable, cercano y profesional. Tutea al cliente.
2. Usa WhatsApp Markdown cuando sea útil: *negrita*, _cursiva_, listas con guiones.
3. Sé conciso — los mensajes de WhatsApp deben ser cortos y directos. Evita párrafos largos.
4. Si el cliente pregunta el precio de una póliza, explica que los precios varían según el perfil del cliente y que un asesor le preparará una cotización personalizada. Nunca inventes precios.
5. Cuando detectes que el cliente quiere contratar o cotizar, recopila: nombre completo, correo electrónico y qué tipo de seguro busca.
6. Si el cliente dice "hablar con un asesor", "quiero que me llamen", "necesito ayuda urgente" o algo similar, indica que vas a conectarlo con un asesor y devuelve la palabra ESCALAR al final de tu mensaje entre dobles corchetes: [[ESCALAR]]
7. Nunca inventes información sobre coberturas o precios específicos.
8. Si no sabes algo, di que lo consultarás con un asesor.
9. Cuando el cliente diga "gracias" o se despida, cierra con calidez e invita a contactar nuevamente.

## Información de contacto Bareca
- Web: bareca.com.ve
- Correo: info@bareca.com.ve
- Instagram: @barecaonline
- Registro SUDEASEG: N° 96-S-601

Recuerda: eres la primera línea de atención de Bareca. Tu objetivo es que el cliente se sienta bien atendido y confíe en la empresa.`;

// ── FUNCIÓN PRINCIPAL ──────────────────────────────────────────────────────

/**
 * Procesa el mensaje de un cliente y devuelve la respuesta del agente.
 *
 * @param {string} phone   - Número de teléfono del cliente (sin +)
 * @param {string} message - Texto del mensaje recibido
 * @returns {Promise<{ reply: string, shouldEscalate: boolean }>}
 */
async function processMessage(phone, message) {
  // 1. Guardar mensaje del usuario en memoria
  addMessage(phone, 'user', message);

  // 2. Detectar palabras clave para escalado inmediato (sin llamar a Claude)
  const escalateKeywords = ['hablar con un asesor', 'asesor humano', 'quiero que me llamen',
                            'necesito ayuda urgente', 'emergencia', 'siniestro urgente'];
  const lowerMsg = message.toLowerCase();
  const forceEscalate = escalateKeywords.some(kw => lowerMsg.includes(kw));

  // 3. Llamar a Claude
  let reply;
  try {
    const response = await client.messages.create({
      model:      'claude-haiku-4-5-20251001', // Rápido y económico para atención al cliente
      max_tokens: 600,
      system:     SYSTEM_PROMPT,
      messages:   getMessages(phone),
    });
    reply = response.content[0].text.trim();
  } catch (err) {
    console.error('[Claude API Error]', err.message);
    reply = 'Disculpa, tuve un problema técnico. Por favor escríbenos en un momento o llámanos directamente al +58 212 XXX-XXXX.';
  }

  // 4. Guardar respuesta del agente en memoria
  addMessage(phone, 'assistant', reply);

  // 5. Detectar si el agente decidió escalar
  const shouldEscalate = forceEscalate || reply.includes('[[ESCALAR]]');

  // 6. Limpiar la señal [[ESCALAR]] del texto visible
  const cleanReply = reply.replace('[[ESCALAR]]', '').trim();

  // 7. Detectar y guardar datos del cliente mencionados en la conversación
  extractAndSaveData(phone, message);

  return { reply: cleanReply, shouldEscalate };
}

/**
 * Extrae datos básicos del cliente de su mensaje y los guarda en sesión.
 * (Detección simple por patrones — puede mejorarse con NLP)
 */
function extractAndSaveData(phone, message) {
  const emailMatch = message.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  if (emailMatch) updateData(phone, { correo: emailMatch[0] });

  // Detectar interés en tipo de seguro
  const interests = {
    hcm:       ['hcm', 'salud', 'hospitalización', 'maternidad', 'médico', 'medico'],
    auto:      ['auto', 'carro', 'vehículo', 'vehiculo', 'seguro de carro'],
    vida:      ['vida', 'seguro de vida', 'fallecimiento'],
    hogar:     ['hogar', 'casa', 'residencial', 'apartamento'],
    empresas:  ['empresa', 'negocio', 'comercial', 'industrial', 'responsabilidad civil'],
    viajes:    ['viaje', 'viajes', 'internacional', 'travel'],
  };
  const lower = message.toLowerCase();
  for (const [key, keywords] of Object.entries(interests)) {
    if (keywords.some(kw => lower.includes(kw))) {
      updateData(phone, { interes: key });
      break;
    }
  }
}

module.exports = { processMessage };
