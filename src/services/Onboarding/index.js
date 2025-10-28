const { getSaptivaAIResponse } = require('../../utils/saptiva_api');
const { updateConvoStatus } = require('../../controllers/webhook.controller');
const { isBuroDataValid } = require('../../controllers/buro.controller');
const { findOrCreateOnboarding, closeOnboardingStatus } = require('../../controllers/onb.controller');
const { getUserRegimen } = require('../../controllers/cotizacion.controller');
const { checkUserDocuments } = require('./helpers')
const { CONTEXT } = require('./prompts');
const { sendTextMessage } = require('../../helpers/messageFunctions');
const { sendWhatsMessage, sendTypingIndicator } = require('../../utils/whatsappEndpoints');
const { textPlainMessage } = require('../../helpers/messagesFormats');

async function handleOnboardingConfirmation(userMessage, userNumber, phonNoId, messageId = null) {

  // Enviar typing indicator antes de procesar con IA
  if (messageId) {
    try {
      await sendTypingIndicator(phonNoId, userNumber, messageId);
    } catch (error) {
      console.error('Error sending typing indicator in Onboarding Confirmation:', error);
    }
  }

  const assistantResponse = await getSaptivaAIResponse(CONTEXT.cancelContext, userMessage, userNumber);
  try {
    // Attempt to parse the assistant's response as JSON
    const match = assistantResponse.match(/\{[\s\S]*\}/);
    const parsedResponse = JSON.parse(match[0]);

    if (parsedResponse.intent === "Proceed") {
      await updateConvoStatus({ userPhone: userNumber, newStatus: "onboarding" });
      await handleOnboarding(userMessage, userNumber, phonNoId)
      return;
    } else if (parsedResponse.intent === "Cancel") {
      await updateConvoStatus({ userPhone: userNumber, newStatus: "Nuevo Chat" });
      const responseMessage = textPlainMessage({
        toInput: userNumber,
        message: parsedResponse.message
      });
      await sendWhatsMessage(phonNoId, responseMessage);
      return;
    }

    await sendTextMessage(phonNoId, userNumber, parsedResponse)
    return;
  } catch (error) {
    const responseMessage = textPlainMessage({
      toInput: userNumber,
      message: assistantResponse
    });
    await sendWhatsMessage(phonNoId, responseMessage);
    return;
  }

}

async function handleOnboarding(userMessage, userNumber, phonNoId, CONTEXT = null, messageId = null) {
  try {
    if (CONTEXT) {
      await updateConvoStatus({ userPhone: userNumber, newStatus: "onboarding" });
    }

    await findOrCreateOnboarding(userNumber);

    const vaildBuro = await isBuroDataValid(userNumber);
    if (!vaildBuro) {
      await updateConvoStatus({ userPhone: userNumber, newStatus: "buro" });
      const userRegimen = await getUserRegimen(userNumber);
      if (!userRegimen) {
        const { handleRegimenSelection } = require('../../helpers/regimenSelection');
        await handleRegimenSelection(userMessage, userNumber, phonNoId);
        return;
      }
      const { handleBuro } = require('../Buro/index');
      await handleBuro(userMessage, userNumber, phonNoId, "Perfecto, ¿puedes indicarme si aceptas los términos y condiciones?");
      return;
    }

    const userRegimen = await getUserRegimen(userNumber);

    const missingDocs = await checkUserDocuments(userNumber, userMessage, "Estás en medio del proceso de onboarding de MAKO", userRegimen);
    if (missingDocs) {
      await sendWhatsMessage(
        phonNoId,
        textPlainMessage({
          toInput: userNumber,
          message: missingDocs
        })
      );
    } else {
      await sendWhatsMessage(
        phonNoId,
        textPlainMessage({
          toInput: userNumber,
          message: `Ya se tienen tus documentos en base de datos. Un agente de MAKO se comunicará contigo para validar la información y presentarte un contrato.`
        })
      );

      await sendWhatsMessage(
        phonNoId,
        textPlainMessage({
          toInput: userNumber,
          message: `Si tienes alguna otra pregunta o necesitas más información sobre nuestros servicios de leasing en el futuro, no dudes en contactarme. ¡Que tengas un excelente día!`
        })
      );

      await updateConvoStatus({ userPhone: userNumber, newStatus: "Nuevo Chat" });
      await closeOnboardingStatus(userNumber);
    }
  } catch (error) {
    console.error("Error in handleOnboarding:", error);
  }
}

module.exports = {
  handleOnboardingConfirmation,
  handleOnboarding
}