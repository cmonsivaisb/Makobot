const { request, response } = require('express')
const { textPlainMessage } = require('../../helpers/messagesFormats');
const { sendWhatsMessage } = require('../../utils/whatsappEndpoints');
const {
    findOrCreateConvo,
    updateConvoStatus,
    saveMessage,
    resetUserData,
    checkForUserDocument
} = require('../../controllers/webhook.controller');
const { handleCotizar, handleProductButtons, handlePostCotizacion } = require('../Cotizacion/index');
const { handleBuro, handleBuroPM } = require('../Buro/index');
const { handleBuroShareholder } = require('../Buro/PM/pm_shareholder');
const { handleOnboardingConfirmation, handleOnboarding } = require('../Onboarding/index');
const { getUserRegimen, updateUserRegimen } = require('../../controllers/cotizacion.controller');
const { createEmailNewUser, sendEmail } = require('../../helpers/mailSender');
const { getSaptivaAIResponse } = require('../../utils/saptiva_api');
const { validateNotificationAttempts, resetAttempts } = require('../../helpers/documentValidations');
const { isValidWhatsAppMessage,
    extractUserMessage,
    handleUnsupportedMessageType,
    processAction,
    handleFallbackMessage, 
    handleMediaMessage,
    sendTypingIndicatorWithDelay} = require('../../helpers/messageFunctions');
const { handleCancelIntent, handlinfoIntent } = require('./helpers');
const { setDocumentBuffer } = require('../../helpers/documentsNotifications');
const { getShareholderNumber } = require('../../controllers/contactShareholder.controller');
const { handleContactShareholder } = require('../Buro/PM/contact_shareholder');
const { handleRegimenSelection } = require('../../helpers/regimenSelection');

const userMessageBuffers = new Map(); // userNumber => { messages: [], timer: null, status: '' }

const postValues = async (req = request, res = response) => {
    const bodyParam = req.body;
    const whatsIdNum = process.env.WHATS_ID_NUMBER;

    if (bodyParam.object && isValidWhatsAppMessage(bodyParam, whatsIdNum)) {
        try {
            res.sendStatus(200);

            const { msgType, userMessage, phonNoId, userNumber, fromName, timestamp, messageId } = extractUserMessage(bodyParam);

            //quickfix for messages that are sent as an error by the meta api for some reason (?).
            {
                const messageTime = timestamp * 1000; // Convertir timestamp de segundos a milisegundos
                const currentTime = Date.now();       // Tiempo actual en milisegundos
                const timeDifference = currentTime - messageTime;
                if (timeDifference > 5 * 60 * 1000) {   // Si el mensaje es mayor a 5 minutos, salir
                    return;
                }
            }

            const change = bodyParam.entry[0].changes[0].value;

            if (msgType !== 'text' && msgType !== 'document' && msgType !== 'image' && msgType !== 'interactive') {
                await handleUnsupportedMessageType(phonNoId, userNumber);
                return;
            }

            //find or create conversation
            const { message, convo } = await findOrCreateConvo({ userPhone: userNumber, userName: fromName });
            const currentStatus = convo.status;
            console.log(message)
            if (message === "New conversation created") {
                const { subject, message } = await createEmailNewUser(fromName);
                await sendEmail({
                    to: "contacto@mako.mx",
                    subject: subject,
                    html: message
                });
            }

            if (userMessage) {
                if (userMessage.trim().toLowerCase() === "reset") {
                    try {
                        await resetUserData(userNumber);
                        await sendWhatsMessage(phonNoId, textPlainMessage({
                            toInput: userNumber,
                            message: "Se ha reiniciado el proceso y limpiado la sesión."
                        }));
                        return;
                    } catch (error) {
                        await sendWhatsMessage(phonNoId, textPlainMessage({
                            toInput: userNumber,
                            message: "Error reiniciando la sesión, por favor inténtalo de nuevo."
                        }));
                        return;
                    }
                }
                
                // Manejar respuestas de botones de régimen
               if (userMessage === "regimen_pf" || userMessage === "regimen_pfae" || userMessage === "regimen_pm") {
                    let regimen;
                    if (userMessage === "regimen_pf") {
                        regimen = "PF";
                    } else if (userMessage === "regimen_pfae") {
                        regimen = "PFAE";
                    } else if (userMessage === "regimen_pm") {
                        regimen = "PM";
                    }
                    
                    // Guardar el régimen
                    await updateUserRegimen(userNumber, regimen);
                    
                    // Actualizar estado a buro
                    await updateConvoStatus({ userPhone: userNumber, newStatus: "buro" });
                    
                    // Mensaje de confirmación
                    const confirmMessage = regimen === "PF" || regimen === "PFAE"
                        ? "Perfecto, procederemos con la evaluación"
                        : "Entendido, procederemos con la evaluación para persona moral.";
                    
                    // Continuar con el flujo apropiado
                    if (regimen === "PFAE" || regimen === "PF") {
                        await handleBuro("Quiero mi evaluación", userNumber, phonNoId, { message: confirmMessage }, messageId);
                    } else {
                        await handleBuroPM("Quiero mi evaluación", userNumber, phonNoId, { message: confirmMessage }, messageId);
                    }
                    return;
                }
                
                // Manejar botones de productos de cotización
                if (currentStatus === "cotizacion" && (userMessage === "agregar_otro" || userMessage === "generar_cotizacion")) {
                    const handled = await handleProductButtons(userMessage, userNumber, phonNoId);
                    if (handled) {
                        return;
                    }
                }
                
                //save message to DB
                // await saveMessage(userNumber, "User", userMessage);
            }

            // Agrupar mensajes para el usuario
            if (!userMessageBuffers.has(userNumber)) {
                userMessageBuffers.set(userNumber, { messages: [], timer: null, status: currentStatus });
            }

            const buffer = userMessageBuffers.get(userNumber);
            if (userMessage) buffer.messages.push(userMessage);

            // Reiniciar el temporizador si ya estaba corriendo
            if (buffer.timer) clearTimeout(buffer.timer);

            // Actualizar el estado por si cambió entre mensajes
            buffer.status = currentStatus;

            // Reiniciar el temporizador para agrupar mensajes
            buffer.timer = setTimeout(async () => {
                const combinedMessage = buffer.messages.join(' ');
                const statusToHandle = buffer.status;
                userMessageBuffers.delete(userNumber); // Limpiar buffer del usuario

                // Guardar mensaje agrupado
                await saveMessage(userNumber, "User", combinedMessage);

                // Detectar palabras clave y cambiar estado si es necesario
                if (combinedMessage.toLowerCase().includes("cotiz")) {
                    await updateConvoStatus({ userPhone: userNumber, newStatus: "cotizacion" });
                } else if (combinedMessage.toLowerCase().includes("evalua") || 
                           combinedMessage.toLowerCase().includes("precalif") ||
                           combinedMessage.toLowerCase().includes("buro") ||
                           combinedMessage.toLowerCase().includes("credito") ||
                           combinedMessage.toLowerCase().includes("historial")) {
                    await updateConvoStatus({ userPhone: userNumber, newStatus: "buro" });
                }

                if (await handleCancelIntent(currentStatus, combinedMessage, userNumber, phonNoId)) {
                    return;
                }
                
                // Refrescar el status después de posibles cambios por palabras clave
                const { convo: updatedConvo } = await findOrCreateConvo({ userPhone: userNumber });
                const updatedStatus = updatedConvo.status;

                // Incluir handlinfoIntent para más flujos, con lógica inteligente para cotización
                if (!["confirmationOnboarding", "Revision_PM"].includes(updatedStatus)) {
                    if (await handlinfoIntent(updatedStatus, combinedMessage, userNumber, phonNoId)) {
                        return;
                    }
                }

                // Ejecutar flujo según estado actual actualizado
                switch (updatedStatus) {
                    case "Nuevo Chat":
                    case "nuevo_chat": {
                        // Enviar typing indicator antes de procesar con IA
                        await sendTypingIndicatorWithDelay(phonNoId, userNumber, messageId, 500);
                        
                        const assistantResponse = await getSaptivaAIResponse("nuevo_chat", combinedMessage, userNumber);
                        try {
                            const match = assistantResponse.match(/\{[\s\S]*\}/);
                            if (match && (match[0].trim().startsWith('{') || match[0].trim().startsWith('['))) {
                                const parsedResponse = JSON.parse(match[0]);
                                if (parsedResponse.action) {
                                    await processAction(combinedMessage, parsedResponse, userNumber, phonNoId);
                                } else {
                                    // Si es JSON válido pero sin acción, usar el mensaje del JSON o respuesta por defecto
                                    const messageToSend = parsedResponse.message || assistantResponse;
                                    await handleFallbackMessage(userNumber, phonNoId, messageToSend);
                                }
                            } else {
                                await handleFallbackMessage(userNumber, phonNoId, assistantResponse);
                            }
                        } catch (e) {
                            console.log("Error parsing JSON response:", e.message);
                            await handleFallbackMessage(userNumber, phonNoId, assistantResponse);
                        }
                        break;
                    }
                    case "cotizacion":
                        await handleCotizar(combinedMessage, userNumber, phonNoId, null, messageId);
                        break;
                    case "post_cotizacion":
                        await handlePostCotizacion(combinedMessage, userNumber, phonNoId);
                        break;
                    case "confirmationOnboarding":
                        await handleOnboardingConfirmation(combinedMessage, userNumber, phonNoId, messageId);
                        break;
                    case "buro":
                        const userRegimenBuro = await getUserRegimen(userNumber);
                        if (userRegimenBuro === "PFAE" || userRegimenBuro === "PF") {
                            await handleBuro(combinedMessage, userNumber, phonNoId, null, messageId);
                        } else if (userRegimenBuro === "PM") {
                            await handleBuroPM(combinedMessage, userNumber, phonNoId, null, messageId);
                        } else {
                            // Si no hay régimen, preguntar al usuario
                            await handleRegimenSelection(combinedMessage, userNumber, phonNoId);
                        }
                        break;
                    case "buro_accionista":
                        // Verificar si es una consulta específica antes del flujo principal
                        if (await handlinfoIntent(updatedStatus, combinedMessage, userNumber, phonNoId)) {
                            return;
                        }
                        await handleBuroShareholder(combinedMessage, userNumber, phonNoId, null, messageId);
                        break;
                    case "contact_accionista":
                        // Verificar si es una consulta específica antes del flujo principal
                        if (await handlinfoIntent(updatedStatus, combinedMessage, userNumber, phonNoId)) {
                            return;
                        }
                        await handleContactShareholder({ shareholderNumber: userNumber, phonNoId, userMessage: combinedMessage });
                        break;
                    case "onboarding":
                        const userRegimen = await getUserRegimen(userNumber);
                        let requiredDocs = [];
                        let docPrompts = {};

                        // Definir checklist según el régimen del usuario
                        if (userRegimen === "PFAE" || userRegimen === "PF") {
                            requiredDocs = [
                                "ID",
                                "Comprobante de Domicilio",
                                "Constancia de Situación Fiscal",
                                "Comprobante de Ingresos",
                                "Comprobante de Ingresos aval",
                                // "Declaración Anual de Impuestos"
                            ];
                            docPrompts = {
                                "ID": "Identificación oficial vigente.",
                                "Comprobante de Domicilio": "Comprobante de domicilio no mayor a 3 meses.",
                                "Constancia de Situación Fiscal": "Constancia de situación fiscal no mayor a 6 meses.",
                                "Comprobante de Ingresos": "Tus últimos 3 estados de cuenta bancarios del mismo banco.",
                                "Comprobante de Ingresos aval": "Los últimos 3 estados de cuenta bancarios del aval del mismo banco.",
                                // "Declaración Anual de Impuestos": "Declaración anual de impuestos de los últimos 2 años.",
                                // "Relación Patrimonial": "Relación patrimonial (opcional)."
                            };
                        } else {
                            requiredDocs = [
                                "Acta Constitutiva",
                                //"Poder Notarial",
                                "Identificación Rep. Legal",
                                "Comprobante de Domicilio",
                                "Constancia de Situación Fiscal",
                                //"Estados Financieros"
                            ];
                            docPrompts = {
                                "Acta Constitutiva": "Acta constitutiva de la empresa (copia legible).",
                                //"Poder Notarial": "Poder notarial del representante legal.",
                                "Identificación Rep. Legal": "Identificación oficial vigente del representante legal y accionista.",
                                "Comprobante de Domicilio": "Comprobante de domicilio (no mayor a 3 meses).",
                                "Constancia de Situación Fiscal": "Constancia de situación fiscal (no mayor a 6 meses).",
                                //"Modificaciones accionarias": "Modificaciones accionarias (si existen, esta es opcional).",
                                //"Información Financiera": "Información financiera de avales. (Esta es opcional).",
                                //"Estados Financieros": "Estados financieros (últimos 2 años, calendario y parcial)."
                            };
                        }

                        // Verificar qué documentos faltan
                        let missingDocs = [];
                        for (const doc of requiredDocs) {
                            let hasDoc = false;
                            if (["Comprobante de Ingresos", "Comprobante de Ingresos aval"].includes(doc)) {
                                hasDoc = await checkForUserDocument(userNumber, doc, 3);
                            } else {
                                hasDoc = await checkForUserDocument(userNumber, doc);
                            }
                            if (!hasDoc) {
                                missingDocs.push(doc);
                            }
                        }

                        // Si faltan documentos:
                        if (missingDocs.length > 0) {
                            // console.log("missing docs: ", missingDocs.length)
                            // Caso 1: Si se recibe un mensaje de texto, verificar primero si es una consulta de información
                            if (msgType === 'text') {
                                // Verificar si es una consulta específica antes de mostrar checklist
                                if (await handlinfoIntent(updatedStatus, combinedMessage, userNumber, phonNoId)) {
                                    return;
                                }
                                
                                await validateNotificationAttempts(userNumber);
                                let checklistMessage = "Para poder continuar con el proceso, por favor, envía los siguientes documentos:\n\n";
                                missingDocs.forEach(doc => {
                                    checklistMessage += `- ${docPrompts[doc]}\n`;
                                });
                                checklistMessage += "\nUna vez que envíes los documentos, te daremos una respuesta en unos minutos.";

                                await sendWhatsMessage(phonNoId, textPlainMessage({ toInput: userNumber, message: checklistMessage }));
                                return; // Se detiene el flujo para esperar la respuesta del usuario.
                            }
                            // Caso 2: Si se recibe un mensaje de media (documento o imagen), enviarlo al extractor
                            else if (msgType === 'document' || msgType === 'image') {
                                await resetAttempts(userNumber);
                                const incomingMessage = change.messages[0];
                                // Llamamos a handleMediaMessage para que guarde el doc y lo envíe al extractor estructurado
                                const extractionResponse = await handleMediaMessage(phonNoId, userNumber, msgType, incomingMessage, "Desconocido");
                                console.log(extractionResponse)
                                if (extractionResponse.success) {
                                    console.log("adding document to buffer")
                                    setDocumentBuffer(userNumber, extractionResponse.id, phonNoId);
                                }
                                // console.log("Respuesta de extracción:", extractionResponse);
                                // console.log("Documentos faltantes:", missingDocs);
                            }
                        } else { // Si no faltan documentos, se continúa con el proceso de onboarding.
                            await handleOnboarding(userMessage, userNumber, phonNoId, null, messageId);
                        }
                        break;
                    default:
                        console.log(`Estado no manejado: ${statusToHandle}`);
                        break;
                }

            }, 7000); // Espera 5 segundos de inactividad

        } catch (error) {
            console.error('Error in postValues:', error);
        }
    }
};

// Webhook callback function without token verification
const callback = (req = request, res = response) => {
    const webhookToken = process.env.WEBHOOK_TOKEN
    const mode = req.query['hub.mode']
    const challange = req.query['hub.challenge']
    const token = req.query['hub.verify_token']
  
    console.log(req.query)
    if (mode && token) {
      if (token === webhookToken && mode === 'subscribe') {
        console.log('WEBHOOK_VERIFIED')
        res.status(200).send(challange)
      } else {
        res.status(403)
      }
    } else {
      res.status(400)
    }
}

module.exports = {
    postValues,
    callback
};