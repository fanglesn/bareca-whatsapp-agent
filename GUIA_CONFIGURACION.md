# 🤖 Agente WhatsApp Bareca — Guía de Configuración

## ¿Cómo funciona?

```
Cliente escribe por WhatsApp
        ↓
Meta envía el mensaje a tu servidor (webhook)
        ↓
El servidor lo procesa con Claude (IA)
        ↓
Claude responde como "Bárbara" de Bareca
        ↓
El servidor envía la respuesta al cliente
        ↓ (si el cliente pide un asesor)
Se notifica automáticamente al asesor humano
```

---

## PASO 1 — Obtener acceso a la API de WhatsApp de Meta

### 1.1 Crear la App en Meta for Developers

1. Ve a **https://developers.facebook.com**
2. Inicia sesión con tu cuenta de Facebook
3. Clic en **"Mis Apps"** → **"Crear app"**
4. Selecciona tipo: **"Business"**
5. Ponle nombre: `Bareca WhatsApp Agent`
6. Conecta tu cuenta de Business (si no tienes, créala en business.facebook.com)

### 1.2 Agregar WhatsApp a tu App

1. En el panel de tu app, clic en **"Agregar producto"**
2. Busca **"WhatsApp"** → clic en **"Configurar"**
3. Conecta o crea tu **WhatsApp Business Account (WABA)**

### 1.3 Obtener tus credenciales

En la sección **WhatsApp → Configuración de la API**:

| Credencial | Dónde encontrarla |
|------------|-------------------|
| `WHATSAPP_TOKEN` | "Token de acceso temporal" (dura 24h) o genera un token permanente |
| `WHATSAPP_PHONE_NUMBER_ID` | El ID numérico del número de teléfono |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | El ID de tu WABA |

> ⚠️ **Número de teléfono:** En el plan gratuito Meta te da un número de prueba. Para producción, necesitas agregar y verificar un número real (puede ser el número de Bareca).

---

## PASO 2 — Obtener tu API Key de Anthropic (Claude)

1. Ve a **https://console.anthropic.com**
2. Regístrate o inicia sesión
3. Ve a **"API Keys"** → **"Create Key"**
4. Copia la clave (empieza con `sk-ant-api03-...`)
5. Guárdala en un lugar seguro — solo se muestra una vez

> El modelo que usa el agente es `claude-haiku-4-5` (el más rápido y económico). Ideal para atención al cliente.

---

## PASO 3 — Desplegar en Railway (hosting en la nube)

### 3.1 Subir el código a GitHub

```bash
# En la carpeta agente-whatsapp
git init
git add .
git commit -m "Agente WhatsApp Bareca v1.0"
git remote add origin https://github.com/TU_USUARIO/bareca-whatsapp-agent
git push -u origin main
```

### 3.2 Crear proyecto en Railway

1. Ve a **https://railway.app** → Regístrate con GitHub
2. Clic en **"New Project"** → **"Deploy from GitHub repo"**
3. Selecciona el repo `bareca-whatsapp-agent`
4. Railway detecta automáticamente que es Node.js y lo despliega

### 3.3 Configurar variables de entorno en Railway

En tu proyecto de Railway → **"Variables"** → agrega una por una:

```
WHATSAPP_TOKEN          = tu_token_de_meta
WHATSAPP_PHONE_NUMBER_ID = tu_phone_number_id
WHATSAPP_BUSINESS_ACCOUNT_ID = tu_waba_id
WEBHOOK_VERIFY_TOKEN    = bareca_webhook_2026
ANTHROPIC_API_KEY       = sk-ant-api03-...
PORT                    = 3000
ASESOR_WHATSAPP         = 584141234567
ASESOR_NOMBRE           = Nombre del Asesor
```

### 3.4 Obtener tu URL pública

Después del deploy, Railway te da una URL como:
```
https://bareca-whatsapp-agent-production.up.railway.app
```

Anótala — la necesitas para el webhook.

---

## PASO 4 — Configurar el Webhook en Meta

1. En Meta for Developers → tu App → **WhatsApp → Configuración**
2. En la sección **"Webhook"**, clic en **"Configurar"**
3. Completa:
   - **URL de callback:** `https://TU-URL-RAILWAY/webhook`
   - **Token de verificación:** `bareca_webhook_2026` (el mismo que pusiste en las variables)
4. Clic en **"Verificar y guardar"** — Meta enviará un GET a tu servidor para verificar

5. Suscríbete a estos eventos:
   - ✅ `messages`
   - ✅ `message_deliveries`

---

## PASO 5 — Probar el agente

1. En Meta for Developers, en la sección de prueba, envía un mensaje desde el **número de prueba de Meta** a tu número de WhatsApp personal
2. Responde desde tu WhatsApp personal — debería activar el agente
3. Revisa los logs en Railway para ver el flujo

> Para producción: agrega el número real de Bareca y completa la verificación del negocio en Meta.

---

## Estructura del proyecto

```
agente-whatsapp/
├── server.js          → Servidor principal y webhook
├── src/
│   ├── agent.js       → Lógica de IA con Claude (prompt de Bárbara)
│   ├── whatsapp.js    → Funciones de la API de WhatsApp
│   └── memory.js      → Memoria de conversaciones por usuario
├── package.json
├── railway.json       → Configuración de despliegue
├── .env.example       → Variables de entorno (copia a .env)
└── .gitignore
```

---

## Costos aproximados

| Servicio | Costo estimado |
|----------|----------------|
| Railway (hosting) | ~$5 USD/mes (plan Hobby) |
| Anthropic Claude Haiku | ~$0.25 USD por 1M tokens de entrada / $1.25 USD por 1M de salida |
| WhatsApp Business API | Primeras 1,000 conversaciones/mes gratis · luego ~$0.06 USD por conversación |

> Un agente atendiendo ~500 clientes/mes costaría aproximadamente **$15–25 USD/mes** en total.

---

## Personalizar al agente

Para cambiar el comportamiento de "Bárbara", edita el `SYSTEM_PROMPT` en **`src/agent.js`**. Puedes:
- Cambiar su nombre
- Agregar información sobre precios o productos específicos
- Agregar preguntas de calificación obligatorias
- Cambiar el tono (más formal, más joven, etc.)

---

## Soporte

Si algo no funciona:
1. Revisa los **logs de Railway** (pestaña "Logs" en el proyecto)
2. Verifica que las variables de entorno estén correctamente configuradas
3. Asegúrate de que el webhook esté verificado en Meta

---

*Agente desarrollado para Bareca Sociedad de Corretaje de Seguros · Junio 2026*
