const { sendWhatsMessage } = require("../utils/whatsappEndpoints");
const { textPlainMessage } = require("./messagesFormats");
const { validateMissingDocuments } = require("./checkMissingDocuments");
const { checkRejectedDocuments } = require("./checkRejectedDocuments");

const docBuffer = new Map();
const extraccionBuffer = new Map();
const timers = new Map();

const setDocumentBuffer = (convo, docId, phonNoId) => {
  if (!docBuffer.has(convo)) {
    docBuffer.set(convo, new Set());
  }

  const userDocs = docBuffer.get(convo);
  userDocs.add(docId);

  // Si ya hay un timer, no hacemos nada (ya está corriendo)
  if (timers.has(convo)) return;

  // Creamos el timer para enviar notificación en 10 segundos
  const timer = setTimeout(() => {
    const docs = Array.from(docBuffer.get(convo));
    const message = docs.length > 1 ? `Hemos recibido tus documentos y se están procesando, te daremos una respuesta en unos minutos.`
      : `Hemos recibido tu documento y se está procesando, te daremos una respuesta en unos minutos.`;
    sendGroupedNotification(convo, message, phonNoId);

    // Limpiar después de enviar
    docBuffer.delete(convo);
    timers.delete(convo);
  }, 10000); // 10 segundos

  timers.set(convo, timer);
}
const setExtraccionBuffer = async (convo, type, phonNoId) => {
  // const missingDocs = []
  if (!extraccionBuffer.has(convo)) {
    extraccionBuffer.set(convo, new Set());
  }
  const userDocs = extraccionBuffer.get(convo);
  userDocs.add(type);
  // Si ya hay un timer, no hacemos nada (ya está corriendo)
  if (timers.has(convo)) return;
  // Creamos el timer para enviar notificación en 10 segundos
  const timer = setTimeout(async () => {
    const docs = Array.from(extraccionBuffer.get(convo));

    let message = `Hemos terminado de analizar ${docs.length > 1 ? 'los siguientes documentos' : "el siguiente documento"}:\r\n`;
    docs.forEach(doc => {
      message += `- ${doc} \r\n`;
    });
    //todo: agregar docuemntos faltantes. 
    await sendGroupedNotification(convo, message, phonNoId);

    const missingDocs = await validateMissingDocuments(convo);
    if (missingDocs.length > 0) {
      let missingMessage = `¿Nos podrían compartir los siguiente documentos para completar el proceso?\r\n`;
      missingDocs.forEach(doc => {
        missingMessage += `- ${doc} \r\n`;
      });
      await sendGroupedNotification(convo, missingMessage, phonNoId);
    }
    const { rejectedDocs, checklistMessage } = await checkRejectedDocuments(convo);
    if (rejectedDocs) {
      let rejectedMessage = checklistMessage;
      await sendGroupedNotification(convo, rejectedMessage, phonNoId);
    }
    // Limpiar después de enviar
    extraccionBuffer.delete(convo);
    timers.delete(convo);
  }, 10000); // 2 minutos

  timers.set(convo, timer);
}

async function sendGroupedNotification(convo, message, phonNoId) {
  await sendWhatsMessage(
    phonNoId,
    textPlainMessage({
      toInput: convo,
      message: message,
    })
  );
}

module.exports = {
  setDocumentBuffer,
  sendGroupedNotification,
  setExtraccionBuffer
};