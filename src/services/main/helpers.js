const axios = require('axios');
const FormData = require('form-data');
const { textPlainMessage } = require('../../helpers/messagesFormats');
const { sendWhatsMessage } = require('../../utils/whatsappEndpoints');
const pool = require('../../configs/db');
const {
    updateConvoStatus,
    getDictionaryEntries,
    findOrCreateBuro,
    endVerification,
    getDocumentIdsWithoutExtraction
} = require('../../controllers/webhook.controller');
const { closeCotizacion } = require('../../controllers/cotizacion.controller');
const { getSaptivaAIResponse } = require('../../utils/saptiva_api');
const { CONTEXT } = require('./prompts');
const { getUserDoc } = require('../../controllers/onb.controller');

/**
 * Función utilitaria para extraer y parsear JSON de respuestas de IA de manera segura
 * @param {string} assistantResponse - La respuesta de la IA
 * @return {Object|null} - El objeto parseado o null si no se pudo parsear
 */
function safeParseAIResponse(assistantResponse) {
    try {
        const match = assistantResponse.match(/\{[\s\S]*\}/);
        if (!match) {
            console.log('No se encontró JSON válido en respuesta de IA:', assistantResponse);
            return null;
        }
        return JSON.parse(match[0]);
    } catch (error) {
        console.error('Error al parsear respuesta de IA:', error);
        return null;
    }
}

async function sendDocumentoToIntegra(document_id) {
    try {
        const [rows] = await pool.execute(
            `SELECT ID, Convo, Type, MimeType
        FROM Documents d
        WHERE d.id = ?
          AND NOT EXISTS (
            SELECT 1
            FROM Extraccion e
            WHERE e.document_id = d.id
          );`,
            [document_id] // Assuming DocumentID is the primary key or identifier
        );

        if (rows.length === 0) {
            throw new Error('Document not found.');
        }
        const mimeType = rows[0].MimeType; // Default type if not provided
        const documentType = rows[0].Type || 'SIN_DOCTYPE'; // Default type if not provided
        const documentBuffer = await getUserDoc(document_id);
        const [type, subtype] = mimeType.split('/');
        const filename = `uploaded-document.${subtype === 'pdf' ? 'pdf' : subtype}`;
        const formData = new FormData();
        formData.append('doc_type', documentType);
        formData.append('document', documentBuffer, {
            filename,
            contentType: mimeType,
        });
        formData.append('convo', rows[0].Convo);
        formData.append('document_id', document_id);

        const uploadResponseStructured = await axios.post(
            'https://xtractor.saptiva.vulcanics.mx/upload-mako',
            formData,
            { headers: formData.getHeaders() }
        );

        // Respuesta inicial (NO el resultado final).
        const structuredData = uploadResponseStructured.data;
        console.log('Respuesta inicial del extractor estructurado:', structuredData);

        // 7. Retornar algo informativo
        return {
            success: true,
            message: 'Documento en proceso de extracción estructurada (asincrónico).',
            data: structuredData
        };
    } catch (error) {
        console.error('Error al enviar el documento a Integra:', error);
    }
}

function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function processAllDocuments() {
    const documentIds = await getDocumentIdsWithoutExtraction();

    for (const id of documentIds) {
        await sendDocumentoToIntegra(id);
        console.log(`Esperando antes de procesar el siguiente documento...`);
        await delay(5000); // 5000ms = 5 segundos de espera
    }
}

async function handleCancelIntent(currentStatus, userMessage, userNumber, phonNoId) {
    // Avoid checking for cancellations if the flow has just started
    if (currentStatus === "Nuevo Chat") return false;

    const messageText = userMessage.toLowerCase().trim();
    const originalMessage = userMessage.trim();

    // IMMEDIATE RETURN CONDITIONS - No further analysis needed

    // 1. Quick RFC check - if message is RFC-like, immediately return false
    const rfcPattern = /^[A-Z]{3,4}\d{6}[A-Z0-9]{2,3}$/i;
    if (rfcPattern.test(originalMessage)) {
        console.log(`RFC detectado: "${originalMessage}" - NO analizar cancelación`);
        return false;
    }

    // 2. Email pattern
    if (/@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(originalMessage)) {
        console.log(`Email detectado: "${originalMessage}" - NO analizar cancelación`);
        return false;
    }

    // 3. Address patterns - múltiples verificaciones
    const addressPatterns = [
        /\bcolonia\b/i, // Contiene "colonia"
        /^.+\s+\d{2,4}.*colonia.*\d{5}$/i, // Calle + número + colonia + CP
        /^.+\d{5}$/, // Termina en código postal de 5 dígitos
        /,.*\d{5}$/, // Tiene coma y termina en CP
        /\b\d{5}\b/ // Contiene código postal de 5 dígitos
    ];

    if (addressPatterns.some(pattern => pattern.test(originalMessage))) {
        console.log(`Dirección detectada: "${originalMessage}" - NO analizar cancelación`);
        return false;
    }

    // 4. Date patterns
    const datePatterns = [
        /\b\d{1,2}\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\s+del?\s+\d{4}\b/i,
        /\b\d{2}\/\d{2}\/\d{4}\b/,
        /\b\d{2}-\d{2}-\d{4}\b/
    ];

    if (datePatterns.some(pattern => pattern.test(originalMessage))) {
        console.log(`Fecha detectada: "${originalMessage}" - NO analizar cancelación`);
        return false;
    }

    // 5. Name patterns (common Mexican names or full name structures)
    const namePatterns = [
        /^[A-ZÁÉÍÓÚÑÜ][a-záéíóúñü]+\s+[A-ZÁÉÍÓÚÑÜ][a-záéíóúñü]+(\s+[A-ZÁÉÍÓÚÑÜ][a-záéíóúñü]+)*$/,
        /^[a-záéíóúñü]+\s+[a-záéíóúñü]+(\s+[a-záéíóúñü]+)*$/i
    ];

    if (namePatterns.some(pattern => pattern.test(originalMessage)) && originalMessage.length < 50) {
        return false;
    }

    // ONLY NOW check for cancellation keywords - be very strict
    const explicitCancelKeywords = [
        'cancelar', 'cancel', 'ya no quiero', 'no me interesa', 'mejor no',
        'dejarlo', 'abandono', 'no continuar', 'quiero salir', 'terminar proceso'
    ];

    const hasExplicitCancel = explicitCancelKeywords.some(keyword =>
        messageText.includes(keyword)
    );

    // If no explicit cancel keywords found, skip LLM call entirely
    if (!hasExplicitCancel) {
        console.log(`No hay palabras EXPLÍCITAS de cancelación en: "${messageText}" - NO analizar`);
        return false;
    }

    // Even if cancel keywords exist, double-check it's not mixed with data
    const mixedDataIndicators = [
        /\d{5}/, // Código postal
        /\d{6,}/, // Números largos (RFC, etc)
        /colonia/i,
        /@/,
        /\d{2}\/\d{2}\/\d{4}/
    ];

    if (mixedDataIndicators.some(pattern => pattern.test(originalMessage))) {
        console.log(`Mensaje con cancelación pero también datos: "${originalMessage}" - NO analizar`);
        return false;
    }

    // Check if user is in a state where cancellation should be restricted
    if (currentStatus == "buro") {
        const buro = await findOrCreateBuro(userNumber);
        const { TermsAccepted } = buro;
        if (!TermsAccepted)
            return false;
    }

    // Check if user is already in a "pending cancellation" state
    const pendingCancellation = await getPendingCancellation(userNumber);

    if (pendingCancellation) {
        // User already received cancellation confirmation, now check their response
        const confirmationKeywords = ['sí', 'si', 'yes', 'confirmo', 'seguro', 'cancelar'];
        const rejectionKeywords = ['no', 'continuar', 'seguir', 'continúo', 'proseguir'];

        const confirmCancel = confirmationKeywords.some(keyword =>
            messageText.includes(keyword)
        );
        const rejectCancel = rejectionKeywords.some(keyword =>
            messageText.includes(keyword)
        );

        if (confirmCancel) {
            // User confirmed cancellation
            await clearPendingCancellation(userNumber);
            await updateConvoStatus({ userPhone: userNumber, newStatus: "Nuevo Chat" });
            await closeCotizacion(userNumber);
            await endVerification(userNumber);

            await sendWhatsMessage(
                phonNoId,
                textPlainMessage({
                    toInput: userNumber,
                    message: "Se ha cancelado el proceso actual. ¿Puedo ayudarte con algo más?"
                })
            );
            return true;
        } else if (rejectCancel) {
            // User rejected cancellation, continue with process
            await clearPendingCancellation(userNumber);
            await sendWhatsMessage(
                phonNoId,
                textPlainMessage({
                    toInput: userNumber,
                    message: "Perfecto, continuemos con el proceso."
                })
            );
            return true;
        }
        // If response is ambiguous, ask again more directly
        await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
                toInput: userNumber,
                message: "Por favor responde 'SÍ' si quieres cancelar el proceso o 'NO' si quieres continuar."
            })
        );
        return true;
    }

    // Only use LLM for initial cancellation detection when keywords are present
    const cancelContext = `
      El usuario escribió: "${userMessage}"
      
      SOLO responde con cancelación si el mensaje es EXPLÍCITAMENTE sobre cancelar el proceso.
      
      Ejemplos de cancelación VÁLIDOS:
      - "cancelar"
      - "ya no quiero continuar"
      - "mejor cancelo"
      - "no me interesa seguir"
      - "quiero parar el proceso"
      
      Ejemplos que NO son cancelación:
      - RFCs, nombres, fechas, direcciones, correos
      - Cualquier información personal
      - Respuestas a preguntas del sistema
      
      RESPONDE SOLO:
      - {"action": "confirmCancel"} - ÚNICAMENTE si es cancelación explícita
      - {"action": "continue"} - Para todo lo demás (incluso si tienes duda)
      `;

    try {
        console.log("Analizando posible cancelación:", userMessage);
        const assistantResponse = await getSaptivaAIResponse(cancelContext, userMessage, userNumber);
        const parsedResponse = JSON.parse(assistantResponse);

        if (parsedResponse.action === "confirmCancel") {
            // Mark user as pending cancellation confirmation
            await setPendingCancellation(userNumber);

            await sendWhatsMessage(
                phonNoId,
                textPlainMessage({
                    toInput: userNumber,
                    message: parsedResponse.message
                })
            );
            return true;
        }
    } catch (error) {
        console.error("Error en handleCancelIntentOptimized:", error);
        return false;
    }

    return false;
}

const handlinfoIntent = async (currentStatus, userMessage, userNumber, phonNoId) => {
    // Patrones que indican que el usuario está respondiendo al flujo, NO haciendo una consulta
    const responsePatterns = [
        // Datos de productos
        /\d+\s*(mil|pesos?|mxn|\$)/i,  // Precios: "20 mil", "pesos", "$"
        /\b(hp|dell|asus|lenovo|apple|samsung|canon|epson)\b/i, // Marcas comunes
        /\b(inspiron|vivobook|thinkpad|macbook|laserjet|pixma)\b/i, // Modelos comunes
        
        // Respuestas típicas del flujo
        /^(sí|si|no|ok|vale|perfecto|correcto|exacto)$/i,
        /^(no\s+(lo\s+)?tengo|no\s+(lo\s+)?sé|no\s+(lo\s+)?recuerdo|no\s+(lo\s+)?conozco)$/i,
        /\b(agregar|generar|finalizar|terminar|otro\s+producto)\b/i,
        
        // Respuestas a preguntas específicas
        /^[a-zA-Z0-9\s]{1,50}$/  // Respuestas cortas típicas
    ];
    
    // Si el mensaje coincide con patrones de respuesta del flujo, no procesar como consulta
    if (responsePatterns.some(pattern => pattern.test(userMessage.trim()))) {
        return false;
    }
    
    // Patrones que SÍ indican una consulta de información
    const questionPatterns = [
        /¿.*\?/,  // Preguntas con signos de interrogación
        /\b(qué\s+es|cómo\s+funciona|para\s+qué\s+sirve|explica|información\s+sobre|ayuda\s+con|me\s+puedes\s+decir)\b/i,
        /\b(dudas?\s+sobre|consulta\s+sobre|pregunta\s+sobre)\b/i
    ];
    
    // Solo proceder si parece una consulta real
    if (!questionPatterns.some(pattern => pattern.test(userMessage))) {
        return false;
    }

    // Fetch dictionary entries from the DB, controlled by the dashboard.
    const { success, data: topics, error } = await getDictionaryEntries();
    if (!success || !topics.length) {
        console.error('Failed to fetch dictionary entries:', error || 'No entries found');
        return false;
    }

    // Build the prompt dynamically from the dictionary
    let infoContext = `
    Verifica el mensaje del usuario y determina si está preguntado sobre alguno de estos tópicos y solo estos tópicos:
    `;
    topics.forEach(({ Keyword, Description }) => {
        infoContext += `\n- ${Keyword}: ${Description}`;
    });
    infoContext += `
    Si detectas que el usuario está preguntando sobre alguno de estos temas, responde con EXACTAMENTE el siguiente formato JSON:
    {
      "topic": "<keyword>"
    }
    No añadas ningún comentario extra. Si no detectas ninguna intención relacionada, responde solo "OK".
    `;

    // Si el usuario se encuentra en un flujo activo crítico, ser más restrictivo
    if (["cotizacion"].includes(currentStatus)) {
        infoContext += `
            CONTEXTO: El usuario está en una cotización activa pero parece hacer una pregunta de información.
            SOLO responde con un tópico si es una pregunta CLARA sobre información general, no sobre el proceso actual.
            Si hay cualquier duda, responde "OK".
        `;
    } else if (["onboarding", "buro"].includes(currentStatus)) {
        infoContext += `
            IMPORTANTE: El usuario está en proceso activo de ${currentStatus}. 
            SOLO responde con un tópico si la pregunta es COMPLETAMENTE diferente al proceso actual y es una consulta específica sobre información.
            Si hay cualquier ambigüedad o si la pregunta podría estar relacionada con el proceso actual, responde "OK".
        `;
    } else if (["buro_accionista", "contact_accionista"].includes(currentStatus)) {
        infoContext += `
            El usuario está en proceso de ${currentStatus}. Puedes responder con tópicos si detectas preguntas específicas de información general.
            Evita responder con tópicos si la pregunta se relaciona directamente con el proceso de verificación o datos personales.
        `;
    } else {
        infoContext += `
            Si el usuario intenta iniciar otro flujo, no respondas con JSON, sino redirígelo al proceso correspondiente.
        `;
    }

    try {
        // Send the user message to the LLM for intent detection
        const assistantResponse = await getSaptivaAIResponse(infoContext, userMessage, userNumber);
        const parsedResponse = safeParseAIResponse(assistantResponse);
        if (!parsedResponse) {
            return false;
        }
        
        // If a valid topic is detected, proceed to handleConsultar
        if (parsedResponse.topic) {
            // Si se detecta un tópico, verificar que esté en la lista
            const foundTopic = topics.find(t => t.Keyword === parsedResponse.topic);
            if (foundTopic) {
                await handleConsultar(parsedResponse.topic, userMessage, userNumber, phonNoId);
                return true;
            } else {
                console.log(`[handlinfoIntent] Tópico "${parsedResponse.topic}" no encontrado en la lista`);
            }
        }
    } catch (error) {
        console.error("Error en handlinfoIntent:", error);
        return false;
    }
    return false;
};

const handleConsultar = async (topicKeyword, userMessage, userNumber, phonNoId) => {
    try {
        // Buscar el contexto asociado al tópico solicitado
        const { success, data, error } = await getDictionaryEntries({ keyword: topicKeyword });
        if (!success || !data.length) {
            console.error('Failed to fetch context for topic:', error || 'No context found');
            await sendWhatsMessage(
                phonNoId,
                textPlainMessage({
                    toInput: userNumber,
                    message: "Lo siento, no encontré información sobre este tema. Intenta nuevamente."
                })
            );
            return;
        }
        const { Context } = data[0];
        const consultaPrompt = `
      Contesta únicamente con el siguiente texto EXACTAMENTE y sin agregar nada más:
      ${Context}
      `;

        // Llamar al LLM con el prompt de consulta
        const assistantResponse = await getSaptivaAIResponse(consultaPrompt, userMessage, userNumber);

        await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
                toInput: userNumber,
                message: assistantResponse.trim() || "Lo siento, no entendí tu solicitud."
            })
        );
    } catch (error) {
        console.error('Error en handleConsultar:', error);
        await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
                toInput: userNumber,
                message: "Ocurrió un error al procesar tu solicitud. Por favor, intenta de nuevo más tarde."
            })
        );
    }
};

module.exports = {
    sendDocumentoToIntegra,
    processAllDocuments,
    handleCancelIntent,
    handlinfoIntent,
    handleConsultar,
    safeParseAIResponse
};