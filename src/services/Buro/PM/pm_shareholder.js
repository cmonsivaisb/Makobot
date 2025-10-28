const { findOrCreateVerificationCode, verifyCode, increaseFailedAttempts, resetFailedAttempts, getStatusCode, updateCodeStatus, ongoingOnboarding, getStatusFromCode } = require("../../../controllers/buro.controller");
const { getUserMail, updateUserCompany, getUserCompany } = require("../../../controllers/cotizacion.controller");
const { updateConvoStatus, getUserName, endVerification, findOrCreateConvo } = require("../../../controllers/webhook.controller");
const { findOrCreateBuroShareholder, updateBuroShareholder, isBuroShareholderDataValid } = require("../../../controllers/buroShareholder.controller");
const { isAddressComplete } = require("../../../helpers/addressValidator");
const { generatePDFWithPuppeteer } = require("../../../helpers/blaklistpdfmaker");
const { generatePDFBuro } = require("../../../helpers/buroDoc");
const { createCodeValidationEmail, sendEmail } = require("../../../helpers/mailSender");
const { textPlainMessage, buttonMessage } = require("../../../helpers/messagesFormats");
const { exportUserData } = require("../../../helpers/writeSheet");
const { processBlacklistData } = require("../../../utils/BlacklistEndpoints");
const { processBuroData } = require("../../../utils/buroEndpoints");
const { getSaptivaAIResponse } = require("../../../utils/saptiva_api");
const { sendWhatsMessage, sendTypingIndicator } = require("../../../utils/whatsappEndpoints");
const { handleOnboarding } = require("../../Onboarding/index");
const { generateShareholderBuroContext, generateMailValidationContext, generateValidationCodeContext, isValidRFC } = require("../helpers");
const { getShareholderMail, getShareholderName } = require("../../../controllers/buroShareholder.controller");
const { MESSAGES } = require("../messages");
const { handleContactShareholder } = require("./contact_shareholder");
const { cleanBuroShareholderData } = require("../../../controllers/contactShareholder.controller");
const { updateUserRegimen } = require("../../../controllers/cotizacion.controller");
/**
 * Función que maneja el proceso de buro.
 * 
 * @param {string} userMessage - Mensaje enviado por el usuario.
 * @param {string} userNumber - Número de teléfono del usuario.
 * @param {string} phonNoId - ID del número asociado al servicio.
 * @param {object|null} parsedResponse - Respuesta parseada opcional de una interacción previa.
 * @returns {Promise<void>} - Returns a promise that resolves when the function execution completes.
 */
async function handleBuroShareholder(userMessage, userNumber, phonNoId, parsedResponse = null, messageId = null) {
  console.log("User number: ", userMessage, userNumber, phonNoId);
  const buro = await findOrCreateBuroShareholder(userNumber);
  const valid = await isBuroShareholderDataValid(userNumber);

  console.log("Buro: ", buro);
  const { Accionista_number, Name, RFC, HomeAddress, Birthday, MailValidated, TermsAccepted, Mail, Accionista_number_confirm } = buro;
  const userMail = await getShareholderMail(userNumber);
  const userName = await getShareholderName(userNumber);

  const userContext = generateShareholderBuroContext(buro, userMail);
  console.log("BURO CONTEXT: ", buro);
  console.log("User context: ", userContext, userMessage, userNumber);

  if (!Name || !RFC || !Birthday || !HomeAddress) {
    try {
      if (Accionista_number) {
        const context = `El usuario debe proporcionar el número de teléfono del accionista principal. Extrae el número de teléfono del siguiente mensaje del usuario y responde con un JSON que contenga el número de teléfono en el siguiente formato:
        {
          "telefonoAccionista":"XXXXXXXXXXXX" // Número de teléfono (solo números) del accionista principal.
        }
        NO AGREGUES NINGÚN DATO ADICIONAL NI MENSAJE O COMENTARIO, SOLO RESPONDE CON UN JSON.
        NO PUEDES CONTESTAR DE NINGUNA OTRA MANERA QUE NO SEA CON UN JSON.`;
        
        // Enviar typing indicator antes de procesar con IA
        if (messageId) {
          try {
            await sendTypingIndicator(phonNoId, userNumber, messageId);
          } catch (error) {
            console.error('Error sending typing indicator in Buro Shareholder (1):', error);
          }
        }
        
        const assistantResponse = await getSaptivaAIResponse(context, userMessage, userNumber, use_SYSTEM_PROMPT = false);
        const match = assistantResponse.match(/\{[\s\S]*\}/);
        const parsedData = JSON.parse(match[0]);
        if (parsedData.telefonoAccionista === Accionista_number) {
          await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
              toInput: userNumber,
              message: `Hemos confirmado el número de teléfono del accionista principal, nos pondremos en contacto con él/ella para solicitar la información necesaria.`
            })
          );
          await updateBuroShareholder(userNumber, { Accionista_number_confirm: true });
          // await handleContactSahreholder(userNumber, Accionista_number, phonNoId);
          // await updateConvoStatus({ userPhone: userNumber, newStatus: "onboarding" });
          await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
              toInput: userNumber,
              message: "Un agente de Mako se pondrá en contacto contigo para continuar el proceso. Si tienes alguna pregunta puedes ponerte en contacto con nosotros a través de nuestro correo electrónico: contacto@mako.mx o al teléfono +52 55 3444 4348"
            })
          );
          await findOrCreateConvo({ userPhone: Accionista_number, userName: Name || "", status: "contact_accionista" });
          const company = await getUserCompany(userNumber);
          await updateUserCompany(Accionista_number, company)
          await updateUserRegimen(Accionista_number, "PFAE");
          await cleanBuroShareholderData(userNumber, Accionista_number);
          await handleContactShareholder({
            userNumber,
            shareholderNumber: Accionista_number,
            phonNoId,
            parsedResponse: null
          });
          // await handleOnboarding(userMessage, userNumber, phonNoId);
          await updateConvoStatus({ userPhone: userNumber, newStatus: "Nuevo Chat" });
          return;
        } else {
          await updateBuroShareholder(userNumber, { Accionista_number: parsedData.telefonoAccionista });
          await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
              toInput: userNumber,
              // message: MESSAGES.shareholder_phone_updated(parsedData.telefonoAccionista)
              message: `El número de teléfono registrado es: +${parsedData.telefonoAccionista}. Si es correcto, por favor, confirma que deseas continuar con este número. Asegúerate que incluye la lada del país y su número completo, por ejemplo: +52 1234567890.`
            })
          );
          return;
        }
      }

      // Enviar typing indicator antes de procesar con IA
      if (messageId) {
        try {
          await sendTypingIndicator(phonNoId, userNumber, messageId);
        } catch (error) {
          console.error('Error sending typing indicator in Buro Shareholder (2):', error);
        }
      }

      const assistantResponse = await getSaptivaAIResponse(userContext, userMessage, userNumber);
      const match = assistantResponse.match(/\{[\s\S]*\}/);
      const parsedData = JSON.parse(match[0]);
      console.log("Parsed data: ", parsedData);
      if (parsedData.telefonoAccionista) {
        await updateBuroShareholder(userNumber, { Accionista_number: parsedData.telefonoAccionista });
        await sendWhatsMessage(
          phonNoId,
          textPlainMessage({
            toInput: userNumber,
            message: `El número de teléfono registrado es: ${parsedData.telefonoAccionista}. Si es correcto, por favor, confirma que deseas continuar con este número. Asegúerate que incluye la lada del país y su número completo, por ejemplo: +52 1234567890.`
          })
        );
        return;
      }
      if (parsedData.RFC) {
        if (!isValidRFC(parsedData.RFC)) {
          await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
              toInput: userNumber,
              message: MESSAGES.no_valid_rfc
            })
          );
          return;
        }
      }

      // Validate the JSON structure
      if (
        parsedData.Name ||
        parsedData.RFC ||
        parsedData.Birthday ||
        parsedData.HomeAddress
      ) {
        console.log("Parsed data: ", parsedData);
        if (parsedData.HomeAddress) {
          const isCompleteAddress = isAddressComplete(parsedData.HomeAddress);
          if (!isCompleteAddress) {
            await sendWhatsMessage(
              phonNoId,
              textPlainMessage({
                toInput: userNumber,
                message: MESSAGES.no_valid_address
              })
            );
            return;
          }
        }

        await updateBuroShareholder(userNumber, parsedData);

        // Check if all required fields are complete
        const isComplete =
          parsedData.Name &&
          parsedData.RFC &&
          parsedData.Birthday &&
          parsedData.HomeAddress;

        if (!isComplete) {
          // Notify the user of what is still missing
          await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
              toInput: userNumber,
              message: parsedData.Message || MESSAGES.rest_of_data,
            })
          );
          return;
        }
        if (!Mail) {
          const email = await getUserMail(userNumber);
          await updateBuroShareholder(userNumber, { Mail: email });
        }
        // Notify the user that the buro process is complete
        const email = await getShareholderMail(userNumber);
        await sendWhatsMessage(
          phonNoId,
          buttonMessage({
            toInput: userNumber,
            bodyText: MESSAGES.send_code(email),
            buttons: [
              { id: 'Quiero_Usar_El_Mismo_Correo', title: 'Correcto' },
              { id: 'Quiero_Usar_Otro_Correo', title: 'Modificar' }
            ]
          })
        );
        return;
      } else {
        await sendWhatsMessage(
          phonNoId,
          textPlainMessage({
            toInput: userNumber,
            message: parsedData.Message
          })
        );
        return;
      }
    } catch (e) {
      await sendWhatsMessage(
        phonNoId,
        textPlainMessage({
          toInput: userNumber,
          message: assistantResponse
        })
      );
      return;
    }
  }

  if (!MailValidated) {
    const context = generateMailValidationContext(buro, userMail);
    
    // Enviar typing indicator antes de procesar con IA
    if (messageId) {
      try {
        await sendTypingIndicator(phonNoId, userNumber, messageId);
      } catch (error) {
        console.error('Error sending typing indicator in Buro Shareholder (3):', error);
      }
    }
    
    const assistantResponse = await getSaptivaAIResponse(context, userMessage, userNumber);
    const match = assistantResponse.match(/\{[\s\S]*\}/);
    const parsedResponse = JSON.parse(match[0]);
    updateBuroShareholder(userNumber, { MailValidated: parsedResponse.Mail });
    try {
      sendVerificationCode(userNumber, phonNoId, parsedResponse.Mail);
    } catch (error) {
      console.log("Error sending verification code: ", error);
      await sendWhatsMessage(
        phonNoId,
        textPlainMessage({
          toInput: userNumber,
          message: MESSAGES.error_general
        })
      );
    }
    return;
  }

  if (MailValidated) {
    try {
      const context = generateValidationCodeContext();
      
      // Enviar typing indicator antes de procesar con IA
      if (messageId) {
        try {
          await sendTypingIndicator(phonNoId, userNumber, messageId);
        } catch (error) {
          console.error('Error sending typing indicator in Buro Shareholder (4):', error);
        }
      }
      
      const assistantResponse = await getSaptivaAIResponse(context, userMessage, userNumber);
      const match = assistantResponse.match(/\{[\s\S]*\}/);
      if (!match) {
        await sendWhatsMessage(
          phonNoId,
          textPlainMessage({
            toInput: userNumber,
            message: assistantResponse,
          })
        );
        return;
      }
      let parsedResponse = JSON.parse(match[0]);

      // Verificamos el código
      const valid = await verifyCode(userNumber, parsedResponse.Code);

      // Si falla la verificación (success === false), discriminamos la razón
      if (!valid.success) {
        if (valid.message === "Code has expired. Please request a new one.") {
          // --- Caso: Código expiró ---
          await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
              toInput: userNumber,
              message: MESSAGES.error_code_buro_expired,
            })
          );

          // Crear y enviar un NUEVO código
          const newVerification = await findOrCreateVerificationCode(userNumber);
          const emailContent = await createCodeValidationEmail(newVerification.Code, Name);

          const emailSent = await sendEmail({
            to: Mail,
            subject: emailContent.subject,
            html: emailContent.message,
          });

          if (emailSent) {
            console.log("Se envió un nuevo código de validación por email.");
          } else {
            console.log("Fallo al enviar el nuevo código.");
          }
          return;
        } else {
          const failedCount = await increaseFailedAttempts(userNumber);

          if (failedCount >= 3) {
            // Si ya van 3 o más
            await sendWhatsMessage(
              phonNoId,
              textPlainMessage({
                toInput: userNumber,
                message: MESSAGES.error_code_buro_attempts,
              })
            );

            await updateConvoStatus({ userPhone: userNumber, newStatus: "Revision" });
            return;
          } else {
            await sendWhatsMessage(
              phonNoId,
              textPlainMessage({
                toInput: userNumber,
                message: MESSAGES.error_code_buro_invalid,
              })
            );
            return;
          }
        }
      }
      // Aquí significa que valid.success === true
      // Resetemos el contador, ya que es un código correcto
      await resetFailedAttempts(userNumber);

      // Revisamos si es el PRIMER o SEGUNDO ingreso correcto
      const validConfirmation = await getStatusCode(userNumber);
      console.log("Valid confirmation: ", validConfirmation);
      // === PRIMER INGRESO CORRECTO ===
      if (!validConfirmation) {
          await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
              toInput: userNumber,
              message: MESSAGES.code_buro_success
            })
          );
          await updateCodeStatus(userNumber, parsedResponse.Code);
        return;
      }

      // === SEGUNDO INGRESO CORRECTO ===
      if (validConfirmation) {
        // Marcamos como "Verified" llamando a verifyCode con tercer parámetro en true
        await verifyCode(userNumber, parsedResponse.Code, true);

        await endVerification(userNumber);

        // Procesamos Buró
        const result = await processBuroData(userNumber, true);
        await processBlacklistData(userNumber, 60, true);

        if (!result.success) {
          await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
              toInput: userNumber,
              message: MESSAGES.not_eligible_for_leasing
            })
          );
          await updateConvoStatus({ userPhone: userNumber, newStatus: "Nuevo Chat" });
          return;
        } else {
          await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
              toInput: userNumber,
              message: MESSAGES.preapproval_success
            })
          );
          // Actualizamos Buro
          await updateBuroShareholder(userNumber, { valid: "y" });
          // Exportamos datos y creamos PDFs
          await exportUserData();
          await generatePDFBuro(userNumber, true);
          await generatePDFWithPuppeteer(userNumber, true);
          // await updateConvoStatus({ userPhone: userNumber, newStatus: "onboarding" });
          const buro = await generatePDFBuro(userNumber);
          if (!buro) {
            await sendWhatsMessage(
              phonNoId,
              textPlainMessage({
                toInput: userNumber,
                message: MESSAGES.buro_pdf_error
              })
            );
            return;
          }
          // await handleOnboarding(userMessage, userNumber, phonNoId);
          await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
              toInput: userNumber,
              message: "Un agente de Mako se pondrá en contacto contigo para continuar el proceso. Si tienes alguna pregunta puedes ponerte en contacto con nosotros a través de nuestro correo electrónico: contacto@mako.mx o al teléfono +52 55 3444 4348"
            })
          );
          await updateConvoStatus({ userPhone: userNumber, newStatus: "Nuevo Chat" });
          return;
        }
      }

    } catch (error) {
      console.log(error);
      // Si falla parseo u otra cosa
      return;
    }
  }
};

async function sendVerificationCode(userNumber, phonNoId, Mail) {
  await sendWhatsMessage(
    phonNoId,
    textPlainMessage({
      toInput: userNumber,
      message: MESSAGES.enter_email_code
    })
  );

  const verification = await findOrCreateVerificationCode(userNumber);

  //Send code
  const userName = await getUserName(userNumber);
  const emailContent = await createCodeValidationEmail(verification.Code, userName);

  // Send the email
  const emailSent = await sendEmail({
    to: Mail,
    subject: emailContent.subject,
    html: emailContent.message,
  });

  if (emailSent) {
    console.log('Validation email sent successfully.');
  } else {
    console.log('Failed to send validation email.');
  }
}

module.exports = {
  handleBuroShareholder,
};