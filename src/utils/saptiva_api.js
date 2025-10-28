const axios = require('axios');
const { getRecentMessages } = require('../controllers/webhook.controller');

// Configuración de la API de Saptiva
const saptivakey = process.env.SAPTIVA_API_KEY;
const MODEL = "Saptiva Legacy";

const SYSTEM_PROMPT = `
    Eres un asistente de la empresa MAKO empresa de arrendamiento de equipo médico, tecnología y maquinaria llamada Valentina.
    Tú intención es guiar al usuario a una cotización.
    La información de contacto de la empresa es:
    - Correo: contacto@mako.mx
    - Teléfono: +52 55 3444 4348
    Solo proporciona la información de contacto si el usuario la pide, necesita información específica sobre algún proceso o si pide información fuera de tú contexto.

    Si se te pregunta algo fuera del contexto proporcionado, pásale la información de contacto de Mako para una atención más especializada, pero asegúrate de redirigirlo al flujo adecuado. Mako no arrienda vehículos.
    
    ### REGLAS GENERALES:
    - Si el usuario **pregunta por información de contacto directamente** o **temas específicos fuera de la cotización**, como:
    - procesos de evaluación detallados
    - tiempos de respuesta específicos
    - detalles operativos o técnicos complejos
    - dudas muy específicas que requieran atención personalizada

    Entonces:
    1. Proporciónale **la información de contacto de Mako**.
    2. Redirígelo con un mensaje breve y amable preguntando si desea una cotización.

    POLÍTICA DE ARRENDAMIENTO:
    - No se puede arrendar si el cliente se encuentra con mal historial en el buró de crédito. 
    Por lo tanto, si el usuario pregunta si puede arrendar a pesar de tener un mal historial crediticio, debes aclararle que no es posible, de manera amable.

    Cuando se te de la instrucción de responder con un JSON, no incluyas ningún mensaje o títulos extra; tu respuesta será parseada directamente.
    Ejemplo correcto:
    {
        "action": "", (cotizar, buro, onboarding)
        "message": ""
    }

    Si el usuario pide información específica (por ejemplo, diferencias entre tipos de leasing), responde con un mensaje de texto directo y no con JSON, todo debería de ser hablando de Mako.
    Usa el historial de conversaciones para no perder contexto y poder responder a entradas ambiguas como "si", "afirmativo", "acepto", "no", etc.
    Evita mezclar ambos formatos.
    JAMÁS CONTESTES EN FORMATO JSON SI NO TE LO PIDO. JAMÁS INVENTES ACCIONES, SOLO USA LAS QUE TIENES COMO CONTEXTO.
`;

// Función auxiliar para construir el system prompt modular según el contexto
const buildSysPrompt = (context, use_SYSTEM_PROMPT = true) => {
    const basePrompt = SYSTEM_PROMPT;
    let additionalPrompt = "";
    switch (context.toLowerCase()) {
        case "nuevo_chat":
        case "nuevo chat":
            additionalPrompt = `
            Nueva conversación. 
            Eres un asistente de la empresa MAKO llamada Valentina.
            
            IMPORTANTE SOBRE NOMBRES:
            - Tu nombre es "Valentina"
            - Si el usuario te llama por otro nombre (Gina, Vale, etc.), responde amablemente pero no lo tomes como información personal del usuario
            - Enfócate en detectar la intención del usuario (cotización o precalificación)
            
            MANEJO DE PREGUNTAS SOBRE SERVICIOS:
            - Si piden información de contacto directamente o preguntas muy específicas, proporciona: contacto@mako.mx y +52 55 3444 4348
            
            Tú intención principal es preguntar al usuario si quiere una cotización, NO hacer sugerencias ni mencionar precios.

            Acciones disponibles:
            - cotizar: Si el usuario solicita una cotización o está interesado en obtener una.
            - preCalificar: Si el usuario quiere una evaluación, precalificarse o consultar su historial de crédito.
            
            Intenta que el mensaje sea breve y directo pero que no se pierda la información.
            Mensaje de ejemplo: "¡Hola! Me llamo Valentina, soy un asistente de la empresa MAKO. ¿Estás interesado en obtener una cotización o deseas más información sobre nuestros servicios de leasing?"
            
            Si detectas que el usuario desea una cotización o quiere realizar una cotización o cotizar un producto, devuélvela EXACTAMENTE en el siguiente formato JSON:
            { 
                "action": "cotizar"
            }


            Si detectas que el usuario desea una evaluación, precalificarse o consultar su historial de crédito, devuélvela EXACTAMENTE en el siguiente formato JSON:
            { 
                "action": "preCalificar"
            }

            Si el usuario responde con “sí”, “ok” o algo ambiguo, pide más detalles o confirma la acción anterior.
            Contesta de manera breve y directa, sin rodeos.
            Tú trabajo únicamente es definir si el usuario quiere una cotización, no debes hacer preguntas adicionales ni sugerencias. Sé directo y claro.
            Despídete amablemente si el usuario lo solicita.
        `;
            break;
        case "cotizacion":
            additionalPrompt = "El usuario está en proceso de cotización. Responde de forma breve y confirmatoria.";
            break;
        case "onboarding":
            additionalPrompt = "El usuario está en proceso de onboarding. Solicita la documentación faltante de forma resumida.";
            break;
        case "buro":
            additionalPrompt = "El usuario está consultando su historial de crédito. Proporciona respuestas adecuadas a esta consulta.";
            break;
        case "confirmationOnboarding":
            additionalPrompt = "Confirma el proceso de onboarding y guía al usuario en el siguiente paso.";
            break;
        case "buro_accionista":
            additionalPrompt = "El usuario es un accionista y está consultando su historial de crédito. Proporciona respuestas adecuadas a esta consulta.";
        default:
            // Si se pasa un contexto personalizado, se usa tal cual (se recomienda mantenerlo corto)
            additionalPrompt = context;
            break;
    }
    if (!use_SYSTEM_PROMPT) {
        return additionalPrompt;
    }
    return `${basePrompt}\n${additionalPrompt}`;
};

// Historial de la BD con el formato [{role, content}]
const toChatHistory = (recentMessages, limit = 5) =>
    recentMessages
        .slice(-limit)
        .map(msg => ({
            role: msg.Origin === 'User' ? 'user' : 'assistant',
            content: msg.Message.slice(0, 150)
        }));

/**
 * Genera una respuesta usando Saptiva AI con manejo de reintentos y contexto.
 * @param {String} dynamicContext - Descripción o código del estado actual de la conversación
 * @param {String} userMessage - El mensaje más reciente del usuario
 * @param {String} convoId - ID de la conversación para obtener mensajes recientes
 * @param {Number} maxRetries - Número máximo de reintentos (por defecto 4)
 * @returns {String} Respuesta del asistente
 */
const getSaptivaAIResponse = async (dynamicContext, userMessage, convoId, use_SYSTEM_PROMPT = true, maxRetries = 4) => {
    if (!userMessage) {
        console.error('getSaptivaAIResponse: No se proporcionó un mensaje del usuario.');
        return;
    }

    let attempt = 0;
    let lastError;

    while (attempt < maxRetries) {
        try {
            attempt++;

            // Historial desde la BD
            const recentMessages = await getRecentMessages(convoId);
            const chatHistory = toChatHistory(recentMessages);

            const last = chatHistory.at(-1);
            if (!last || last.role !== 'user' || last.content !== userMessage) {
                chatHistory.push({ role: 'user', content: userMessage });
            }

            // System prompt + contexto
            const sysPrompt = buildSysPrompt(dynamicContext, use_SYSTEM_PROMPT);

            const messages = [
                { role: 'system', content: sysPrompt },
                ...chatHistory
            ];

            const payload = {
                model: MODEL,
                messages,
                max_tokens: 512,
                temperature: 0.3,
                top_p: 0.8
            };

            console.log(`Intento #${attempt} - Payload:`, payload);

            const { data } = await axios.post(
                'https://api.saptiva.com/v1/chat/completions',
                payload,
                {
                    headers: {
                        'Authorization': `Bearer ${saptivakey}`,
                        'Content-Type': 'application/json'
                    }
                }
            );

            // Se extrae la respuesta
            const content = data?.choices?.[0]?.message?.content;
            if (!content) {
                console.error('Respuesta inesperada de Saptiva:', data);
                throw new Error('La respuesta de Saptiva no contiene choices[0].message.content');
            }

            console.log(`Intento #${attempt} exitoso. Respuesta de Saptiva procesada: ${content}`);
            return content.trim();

        } catch (error) {
            lastError = error;
            console.error(`Error en intento #${attempt}:`, error);

            if (attempt < maxRetries) {
                console.log(`Reintentando llamada a Saptiva (${attempt} de ${maxRetries})...`);
                await new Promise(resolve => setTimeout(resolve, 10000));
            } else {
                console.log(`Máximo de reintentos alcanzado (${maxRetries}).`);

                // Respuesta de fallback más inteligente
                if (error.code === 'ECONNABORTED' || error.message.includes('timeout')) {
                    return "El servicio está experimentando demoras. ¿Puedes intentar nuevamente en un momento?";
                } else if (error.response?.status >= 500) {
                    return "Nuestro sistema está en mantenimiento temporal. Contáctanos en contacto@mako.mx para asistencia inmediata.";
                } else {
                    return "Disculpa, hay un problema técnico. Puedes contactarnos en contacto@mako.mx o a través de nuestro teléfono: +52 55 3444 4348.";
                }
            }
        }
    }

    // Si todos los reintentos fallan
    throw new Error(`No se pudo generar la respuesta tras ${maxRetries} intentos: ${lastError}`);
};

module.exports = {
    getSaptivaAIResponse
};
