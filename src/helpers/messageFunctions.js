const { normalizePhoneNumber } = require('../helpers/trimPrefixDigits')
const { textPlainMessage } = require("../helpers/messagesFormats");
const { sendWhatsMessage, sendTypingIndicator } = require("../utils/whatsappEndpoints");
const { default: axios } = require('axios');
const { saveUserDoc } = require('../controllers/onb.controller');
const { handleCotizar } = require('../services/Cotizacion/index');
const { handleBuro, handleBuroPM } = require('../services/Buro/index');
function isValidWhatsAppMessage(bodyParam, whatsIdNum) {
    const change = bodyParam.entry[0].changes[0].value;
    return change.messages && change.metadata.phone_number_id === whatsIdNum;
}

function extractUserMessage(bodyParam) {
    const change = bodyParam.entry[0].changes[0].value;
    const msgType = change.messages[0].type;
    const phonNoId = change.metadata.phone_number_id;
    const userNumber = normalizePhoneNumber(change.contacts[0].wa_id);
    const fromName = change.contacts[0].profile.name;
    const timestamp = change.messages[0].timestamp;
    const messageId = change.messages[0].id; // Extract message ID for typing indicators
    let userMessage = '';

    if (msgType === 'text') {
        userMessage = change.messages[0].text.body;
    } else if (msgType === 'interactive') {
        const interactiveType = change.messages[0].interactive.type;
        if (interactiveType === 'list_reply') {
            userMessage = change.messages[0].interactive.list_reply.id; // Extract list reply ID
        } else if (interactiveType === 'button_reply') {
            userMessage = change.messages[0].interactive.button_reply.id; // Extract button reply ID
        }
    }

    return { msgType, userMessage, phonNoId, userNumber, fromName, timestamp, messageId };
}

async function handleUnsupportedMessageType(phonNoId, userNumber) {
    const assistanceMessage = "En este momento solamente soy capaz de entender mensajes de texto, ¿podrías, por favor, explicarme en qué te puedo ayudar con un mensaje escrito?";
    await sendTextMessage(phonNoId, userNumber, assistanceMessage);
}

async function sendTextMessage(phonNoId, userNumber, message) {
    const resSmg = textPlainMessage({ toInput: userNumber, message });
    await sendWhatsMessage(phonNoId, resSmg);
}

async function processAction(userMessage, parsedResponse, userNumber, phonNoId) {
    const { updateConvoStatus } = require('../controllers/webhook.controller');
    const { getUserRegimen } = require('../controllers/cotizacion.controller');
    const { handleRegimenSelection } = require('./regimenSelection');
    
    switch (parsedResponse.action) {
        case "cotizar":
            await updateConvoStatus({ userPhone: userNumber, newStatus: "cotizacion" });
            await handleCotizar(userMessage, userNumber, phonNoId, parsedResponse);
            break;
        case "preCalificar":
            await updateConvoStatus({ userPhone: userNumber, newStatus: "buro" });
            
            // Verificar si tiene régimen
            const userRegimen = await getUserRegimen(userNumber);
            if (!userRegimen) {
                // Si no tiene régimen, iniciar selección de régimen
                await handleRegimenSelection(userMessage, userNumber, phonNoId);
            } else if (userRegimen === "PFAE" || userRegimen === "PF") {
                await handleBuro(userMessage, userNumber, phonNoId, parsedResponse);
            } else if (userRegimen === "PM") {
                await handleBuroPM(userMessage, userNumber, phonNoId, parsedResponse);
            }
            break;
        default:
            console.log("Unknown action received:", parsedResponse.action);
    }
}

async function handleFallbackMessage(userNumber, phonNoId, assistantResponse) {
  // Si assistantResponse es un objeto, extraer el mensaje o convertir a string
  let messageToSend;
  if (typeof assistantResponse === 'object' && assistantResponse !== null) {
    messageToSend = assistantResponse.message || assistantResponse.text || "Disculpa, no entendí tu mensaje. ¿Podrías reformularlo?";
  } else {
    messageToSend = assistantResponse;
  }
  
  const fallbackMessage = textPlainMessage({ toInput: userNumber, message: messageToSend });
  await sendWhatsMessage(phonNoId, fallbackMessage);
}

async function handleMediaMessage(phonNoId, userNumber, msgType, message, doctype) {
    let documentName = null;
    try {
      console.log("Mensaje de media recibido handle:", message[msgType]);
      // 1. Extraer detalles del archivo
      const mediaId = message[msgType].id;
      const mimeType = message[msgType].mime_type;
      documentName = message[msgType].filename;
      const MAX_FILE_SIZE = 5 * 1024 * 1024;
  
      // 2. Obtener la URL
      const mediaUrlResponse = await axios.get(
        `https://graph.facebook.com/v12.0/${mediaId}`,
        { headers: { Authorization: `Bearer ${process.env.WHATS_LONG_TOKEN}` } }
      );
  
      // 3. Verificar el tamaño del archivo
      const headResponse = await axios.head(mediaUrlResponse.data.url, {
        headers: { Authorization: `Bearer ${process.env.WHATS_LONG_TOKEN}` }
      });
  
      const fileSize = parseInt(headResponse.headers['content-length'], 10);
      if (fileSize > MAX_FILE_SIZE) {
        await sendWhatsMessage(
          phonNoId,
          textPlainMessage({
            toInput: userNumber,
            message: `Lo siento, el archivo ${documentName || ""} que intentas enviar es demasiado grande. Por favor, envía un documento con un peso de 5MB o menos.`,
          })
        );
        return {
          success: false,
          message: 'El documento es mayor a 5MB.'
        };
      }
  
      // 4. Descargar el archivo como buffer
      const mediaResponse = await axios.get(mediaUrlResponse.data.url, {
        responseType: 'arraybuffer',
        headers: { Authorization: `Bearer ${process.env.WHATS_LONG_TOKEN}` }
      });
  
      // 4. Guardar el archivo en tu BD (tabla Documents) y obtener su ID
      const isSaved = await saveUserDoc(userNumber, mediaResponse.data, doctype, documentName, mimeType);
      if (isSaved < 0) {
        throw new Error('Error al guardar el documento');
      }
  
      // 5. Preparar form-data para extractor estructurado
      // const documentBuffer = await getUserDoc(isSaved);
      // const [type, subtype] = mimeType.split('/');
      // const filename = `uploaded-document.${subtype === 'pdf' ? 'pdf' : subtype}`;
  
      // const formDataStructured = new FormData();
      // formDataStructured.append('doc_type', doctype || 'SIN_DOCTYPE');
      // formDataStructured.append('document', documentBuffer, {
      //   filename,
      //   contentType: mimeType,
      // });
      // formDataStructured.append('convo', userNumber);
      // formDataStructured.append('document_id', isSaved);
  
      // console.log('Enviando al extractor estructurado...');
      // console.log('Tipo de documento enviado::::::::::', mimeType, documentName);
      // // return {
      // //   success: true
      // // }
      // const uploadResponseStructured = await axios.post(
      //   'https://xtractor.saptiva.vulcanics.mx/upload-mako',
      //   formDataStructured,
      //   { headers: formDataStructured.getHeaders() }
      // );
  
      // // Respuesta inicial (NO el resultado final).
      // const structuredData = uploadResponseStructured.data;
      // console.log('Respuesta inicial del extractor estructurado:', structuredData);
  
      // // 7. Retornar algo informativo
      // return {
      //   success: true,
      //   message: 'Documento en proceso de extracción estructurada (asincrónico).',
      //   data: structuredData
      // };
      return {
        success: true,
        message: 'Documento guardado exitosamente.',
        id: isSaved
      }
  
    } catch (error) {
      console.error(`Error al procesar el mensaje multimedia para el usuario ${userNumber}:`, error);
      await sendWhatsMessage(
        phonNoId,
        textPlainMessage({
          toInput: userNumber,
          message: `Lo siento, hubo un problema procesando tu archivo ${documentName}. Por favor, inténtalo de nuevo.`,
        })
      );
      throw error;
    }
  }

async function forcePreCalificar(userNumber, phonNoId, userMessage = "Quiero mi evaluación") {
    const { updateConvoStatus } = require('../controllers/webhook.controller');
    
    // Forzar el cambio de estado a "buro"
    await updateConvoStatus({ userPhone: userNumber, newStatus: "buro" });
    
    // Llamar directamente al handler de buro
    await handleBuro(userMessage, userNumber, phonNoId);
    
    console.log(`Usuario ${userNumber} forzado al flujo de precalificación`);
}

// Send typing indicator to show user that bot is preparing a response
async function sendTypingIndicatorWithDelay(phonNoId, userNumber, messageId, delayMs = 1000) {
    try {
        // Enviar el typing indicator
        await sendTypingIndicator(phonNoId, userNumber, messageId);
        
        // Opcional: agregar un pequeño delay para simular tiempo de escritura
        if (delayMs > 0) {
            await new Promise(resolve => setTimeout(resolve, delayMs));
        }
        
    } catch (error) {
        console.error(`Error sending typing indicator for user ${userNumber}:`, error);
        // No interrumpir el flujo principal si falla el typing indicator
    }
}

module.exports = {
    isValidWhatsAppMessage,
    extractUserMessage,
    handleUnsupportedMessageType,
    sendTextMessage,
    processAction,
    handleFallbackMessage,
    handleMediaMessage,
    forcePreCalificar,
    sendTypingIndicatorWithDelay
};