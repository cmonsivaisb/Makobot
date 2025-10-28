const { getSaptivaAIResponse } = require("../../../utils/saptiva_api");
const { sendWhatsMessage } = require("../../../utils/whatsappEndpoints");
const { textPlainMessage, buttonMessage } = require("../../../helpers/messagesFormats");
const {
    findOrCreateVerificationCode,
    verifyCode,
    increaseFailedAttempts,
    resetFailedAttempts,
    getStatusCode,
    updateCodeStatus,
    getStatusFromCode } = require("../../../controllers/buro.controller");
const {
    findOrCreateContactShareholder,
    updateContactShareholder,
    updateContactShareholderStatus,
    isContactShareholderConfirmed,
    cleanBuroShareholderData,
    getUserNumber } = require('../../../controllers/contactShareholder.controller')
const { findOrCreateBuroShareholder, updateBuroShareholder } = require('../../../controllers/buroShareholder.controller')
const { findOrCreateConvo, getUserName } = require("../../../controllers/webhook.controller");
const { getUserCompany } = require("../../../controllers/cotizacion.controller");
const { MESSAGES } = require("../messages");
const { getShareholderMail, getShareholderName } = require("../../../controllers/buroShareholder.controller");
const { isAddressComplete } = require("../../../helpers/addressValidator");
const { generateShareholderContactBuroContext, generateMailValidationContext, generateValidationCodeContext, isValidRFC, generatePMBuroContext } = require("../helpers");
const { createCodeValidationEmail, sendEmail } = require("../../../helpers/mailSender");
const { getUserMail, updateUserCompany } = require("../../../controllers/cotizacion.controller");
const { updateConvoStatus, endVerification } = require("../../../controllers/webhook.controller");
const { processBlacklistData } = require("../../../utils/BlacklistEndpoints");
const { processBuroData } = require("../../../utils/buroEndpoints");
const { exportUserData } = require("../../../helpers/writeSheet");
const { generatePDFWithPuppeteer } = require("../../../helpers/blaklistpdfmaker");
const { generatePDFBuro } = require("../../../helpers/buroDoc");

const STATUS = {
    CONTACTANDO: 'Contactando',
    ESPERANDO_RESPUESTA: 'Esperando Respuesta',
    CONFIRMANDO: 'Confirmando',
    RECOLECTANDO_INFORMACION: 'Recolectando Información',
    COMPLETADO: 'Completado',
    NUMERO_EQUIVOCADO: 'Numero Equivocado',
    ERROR: 'Error'
}

/**
 * Función para contactar al accionista principal por medio de su número telefónico en caso de que el usuario no conozca su información personal.
 * 
 * @param {string} userMessage - Mensaje enviado por el usuario.
 * @param {string} userNumber - Número de teléfono del usuario.
 * @param {string} phonNoId - ID del número asociado al servicio.
 * @param {object|null} parsedResponse - Respuesta parseada opcional de una interacción previa.
 * @returns {void} - Respuesta vacía.
 */
async function handleContactShareholder({ userNumber = null, shareholderNumber, phonNoId, userMessage, parsedResponse = null }) {
    console.log("handleContactShareholder called with:", { userNumber, shareholderNumber, phonNoId, parsedResponse });
    // Verifica si el número del accionista es válido
    if (!shareholderNumber) {
        throw new Error("Número de teléfono del accionista o del usuario no proporcionado.");
    }

    if (!userNumber) {
        userNumber = await getUserNumber(shareholderNumber);
        if (!userNumber) {
            throw new Error("Número de teléfono del usuario no proporcionado.");
        }
        console.log("Número de usuario creado o encontrado:", userNumber);
    }
    console.log("Número de usuario:", userNumber, "Número de accionista:", shareholderNumber, "ID del número:", phonNoId);
    const { confirmation, status } = await findOrCreateContactShareholder(userNumber, shareholderNumber);
    const buro = await findOrCreateBuroShareholder(userNumber);
    const { Name, RFC, HomeAddress, Birthday, MailValidated, TermsAccepted, Mail } = buro;
    const userMail = await getShareholderMail(userNumber);
    const userContext = generateShareholderContactBuroContext(buro, userMail);
    console.log("BURO Data: ", buro, confirmation);
    console.log("User context: ", userContext);
    console.log('confirmation:', confirmation, 'typeof:', typeof confirmation, '!confirmation:', !confirmation);
    console.log(!confirmation)
    if (!confirmation || confirmation === 0 || confirmation === "0" || confirmation === null || confirmation === undefined) {
        const userCompany = await getUserCompany(shareholderNumber);
        const userName = await getUserName(userNumber);
        await updateContactShareholderStatus(userNumber, shareholderNumber, STATUS.CONTACTANDO);
        const context = `Hemos contactado al accionista principal de ${userCompany}, necesitamos confirmar que el usuario es el accionista principal de la empresa.
        Si confirma que es el accionista regresa el siguiente JSON:
        {
            "confirmation": true
        }
        Si no es el accionista regresa el siguiente JSON:
        {
            "confirmation": false
        }
        Si no puedes confirmar la información, regresa el siguiente JSON:
        {
            "confirmation": null
        }
        NO AGREGUES NINGÚN DATO ADICIONAL NI MENSAJE O COMENTARIO, SOLO RESPONDE CON UN JSON.
        NO PUEDES CONTESTAR DE NINGUNA OTRA MANERA QUE NO SEA CON UN JSON.`;
        const assistantResponse = await getSaptivaAIResponse(context, "Hola", shareholderNumber, use_SYSTEM_PROMPT = false);
        console.log("AssistantResponse en Contact accionista: ", assistantResponse);
        if (assistantResponse.match(/\{[\s\S]*\}/)) {
            const match = assistantResponse.match(/\{[\s\S]*\}/);
            let jsonString = match[0];
            jsonString = jsonString.replace(/([{,]\s*)(\w+)\s*:/g, '$1"$2":');
            const parsedData = JSON.parse(jsonString);
            await updateContactShareholderStatus(userNumber, shareholderNumber, STATUS.CONFIRMANDO);
            if (parsedData.confirmation === true) {
                console.log("Parsed Data al contactar al accionista:", parsedData, assistantResponse);
                await updateContactShareholder(userNumber, shareholderNumber, parsedData);
                await updateContactShareholderStatus(userNumber, shareholderNumber, STATUS.RECOLECTANDO_INFORMACION);
                await sendWhatsMessage(
                    phonNoId,
                    textPlainMessage({
                        toInput: shareholderNumber,
                        message: `Muy bien. Ahora podemos proceder a recolectar la información necesaria para consultar tu buró de crédito.`
                    })
                );
                if (!TermsAccepted) {
                    // Send the button message
                    await sendWhatsMessage(
                        phonNoId,
                        buttonMessage({
                            toInput: shareholderNumber,
                            bodyText: MESSAGES.terms_and_conditions,
                            buttons: [
                                { id: 'Aceptar', title: 'Aceptar' },
                                { id: 'NoAceptar', title: 'No aceptar' }
                            ]
                        })
                    );
                    return;
                }
            } else if (parsedData.confirmation === false) {
                console.log("Enviando mensaje al accionista para confirmar información... en parsedData.confirmation === false", shareholderNumber, userNumber);
                await sendWhatsMessage(
                    phonNoId,
                    textPlainMessage({
                        toInput: shareholderNumber,
                        // message: MESSAGES.shareholder_phone_updated(parsedData.telefonoAccionista)
                        message: `Entiendo que no eres el accionista principal de la empresa. Nos pondremos en contacto con ${userName} para confirmar la información. Muchas gracias por tu tiempo.`
                    })
                );
                await updateContactShareholderStatus(userNumber, shareholderNumber, STATUS.NUMERO_EQUIVOCADO);
                return;
            } else if (parsedData.confirmation === null) {
                console.log("Enviando mensaje al accionista para confirmar información... en parsedData.confirmation === null", shareholderNumber, userNumber);
                await sendWhatsMessage(
                    phonNoId,
                    textPlainMessage({
                        toInput: shareholderNumber,
                        // message: MESSAGES.shareholder_phone_updated(parsedData.telefonoAccionista)
                        message: `Hola, soy Valentina de Mako Capital. Nos ponemos en contacto contigo porque estamos en proceso de arrendarle equipo a ${userCompany}. Para esto, necesitamos hacer la consulta de tu buró de crédito, ya que nos comentó ${userName} que eres accionistas de la empresa`
                    })
                );
                await updateContactShareholderStatus(userNumber, shareholderNumber, STATUS.CONFIRMANDO);
                return;
            }
        }
        console.log("Enviando mensaje al accionista para confirmar información... desde fuera", shareholderNumber, userNumber);
        await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
                toInput: shareholderNumber,
                // message: MESSAGES.shareholder_phone_updated(parsedData.telefonoAccionista)
                message: `Hola, soy Valentina de Mako Capital. Nos ponemos en contacto contigo porque estamos en proceso de arrendarle equipo a ${userCompany}. Para esto, necesitamos hacer la consulta de tu buró de crédito, ya que nos comentó ${userName} que eres accionistas de la empresa`
            })
        );
        await updateContactShareholderStatus(userNumber, shareholderNumber, STATUS.CONFIRMANDO);
        return;
    }

    if (!TermsAccepted || TermsAccepted == "Denied") {
        try {
            console.log("Solicitando aceptación de términos y condiciones al accionista:", shareholderNumber);
            const assistantResponse = await getSaptivaAIResponse(userContext, userMessage, shareholderNumber, use_SYSTEM_PROMPT = false);
            // Try parsing the assistantResponse as JSON
            const match = assistantResponse.match(/\{[\s\S]*\}/);
            const parsedResponse = JSON.parse(match[0]);

            if (parsedResponse?.TermsAccepted) {
                if (parsedResponse.TermsAccepted == "Denied") {
                    await sendWhatsMessage(
                        phonNoId,
                        textPlainMessage({
                            toInput: shareholderNumber,
                            message: MESSAGES.terms_not_accepted
                        })
                    );
                    await updateConvoStatus({ userPhone: shareholderNumber, newStatus: "Nuevo Chat" });
                    await updateBuroShareholder(shareholderNumber, { TermsAccepted: false });
                    await updateContactShareholderStatus(userNumber, shareholderNumber, STATUS.ERROR);
                    return;
                }
                await updateBuroShareholder(userNumber, { TermsAccepted: true });
            } else {
                await sendWhatsMessage(
                    phonNoId,
                    buttonMessage({
                        toInput: shareholderNumber,
                        bodyText: MESSAGES.terms_and_conditions,
                        buttons: [
                            { id: 'Aceptar', title: 'Aceptar' },
                            { id: 'NoAceptar', title: 'No aceptar' }
                        ]
                    })
                );
                return;
            }
        } catch (error) {
            // If parsing fails, treat as a plain message
            console.log(error)
            await sendWhatsMessage(
                phonNoId,
                textPlainMessage({
                    toInput: userNumber,
                    message: MESSAGES.terms_not_accepted
                })
            );
            return;
        }
    }

    if (!Name || !RFC || !Birthday || !HomeAddress) {
        try {
            const buro = await findOrCreateBuroShareholder(userNumber);
            const userContext = generateShareholderContactBuroContext(buro, userMail);
            const assistantResponse = await getSaptivaAIResponse(userContext, userMessage, userNumber);
            const match = assistantResponse.match(/\{[\s\S]*\}/);
            const parsedData = JSON.parse(match[0]);
            console.log("Parsed data: ", parsedData);
            if (parsedData.RFC) {
                if (!isValidRFC(parsedData.RFC)) {
                    await sendWhatsMessage(
                        phonNoId,
                        textPlainMessage({
                            toInput: shareholderNumber,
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
                                toInput: shareholderNumber,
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
                            toInput: shareholderNumber,
                            message: parsedData.Message || MESSAGES.rest_of_data,
                        })
                    );
                    return;
                }
            } else {
                await sendWhatsMessage(
                    phonNoId,
                    textPlainMessage({
                        toInput: shareholderNumber,
                        message: parsedData.Message
                    })
                );
                return;
            }
        } catch (e) {
            console.log(e)
            await sendWhatsMessage(
                phonNoId,
                textPlainMessage({
                    toInput: shareholderNumber,
                    message: assistantResponse
                })
            );
            return;
        }
    }

    if (!Mail) {
        const context = `Si detectas que el usuario te ha proporcionado su correo electrónico, devuélvelo en el siguiente formato JSON:
            {
                "Mail": "correo@email.com"//El correo electrónico del usuario
            {
            Si no te proporciona su correo electrónico, devuelve el siguiente JSON:
            {
                "Mail": null
            }
            NO AGREGUES NINGÚN DATO ADICIONAL NI MENSAJE O COMENTARIO, SOLO RESPONDE CON UN JSON.
            NO PUEDES CONTESTAR DE NINGUNA OTRA MANERA QUE NO SEA CON UN JSON.`;
        const assistantResponse = await getSaptivaAIResponse(context, userMessage, shareholderNumber, use_SYSTEM_PROMPT = false);
        const match = assistantResponse.match(/\{[\s\S]*\}/);
        let jsonString = match[0];
        jsonString = jsonString.replace(/([{,]\s*)(\w+)\s*:/g, '$1"$2":');
        const parsedData = JSON.parse(jsonString);
        console.log("Parsed data for email: ", parsedData, assistantResponse);
        if (!parsedData.Mail) {
            await sendWhatsMessage(
                phonNoId,
                textPlainMessage({
                    toInput: shareholderNumber,
                    message: MESSAGES.get_user_email
                })
            );
            return;
        } else {
            await updateBuroShareholder(userNumber, { Mail: parsedData.Mail });
        }
    }

    if (!MailValidated) {
        const context = generateMailValidationContext(buro, userMail);
        const assistantResponse = await getSaptivaAIResponse(context, userMessage, shareholderNumber, use_SYSTEM_PROMPT = false);
        const match = assistantResponse.match(/\{[\s\S]*\}/);
        const parsedResponse = JSON.parse(match[0]);
        updateBuroShareholder(userNumber, { MailValidated: parsedResponse.Mail });
        try {
            sendVerificationCode(shareholderNumber, phonNoId, parsedResponse.Mail);
        } catch (error) {
            console.log("Error sending verification code: ", error);
            await sendWhatsMessage(
                phonNoId,
                textPlainMessage({
                    toInput: shareholderNumber,
                    message: MESSAGES.error_general
                })
            );
        }
        return;
    }

    if (MailValidated) {
        try {
            const context = generateValidationCodeContext();
            const assistantResponse = await getSaptivaAIResponse(context, userMessage, shareholderNumber);
            const match = assistantResponse.match(/\{[\s\S]*\}/);
            if (!match) {
                await sendWhatsMessage(
                    phonNoId,
                    textPlainMessage({
                        toInput: shareholderNumber,
                        message: assistantResponse,
                    })
                );
                return;
            }
            let parsedResponse = JSON.parse(match[0]);

            // Verificamos el código
            const valid = await verifyCode(shareholderNumber, parsedResponse.Code);

            // Si falla la verificación (success === false), discriminamos la razón
            if (!valid.success) {
                if (valid.message === "Code has expired. Please request a new one.") {
                    // --- Caso: Código expiró ---
                    await sendWhatsMessage(
                        phonNoId,
                        textPlainMessage({
                            toInput: shareholderNumber,
                            message: MESSAGES.error_code_buro_expired,
                        })
                    );

                    // Crear y enviar un NUEVO código
                    const newVerification = await findOrCreateVerificationCode(shareholderNumber);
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
                    const failedCount = await increaseFailedAttempts(shareholderNumber);

                    if (failedCount >= 3) {
                        // Si ya van 3 o más
                        await sendWhatsMessage(
                            phonNoId,
                            textPlainMessage({
                                toInput: shareholderNumber,
                                message: MESSAGES.error_code_buro_attempts,
                            })
                        );
                        await updateContactShareholderStatus(userNumber, shareholderNumber, STATUS.ERROR);
                        // await updateConvoStatus({ userPhone: shareholderNumber, newStatus: "Revision" });
                        return;
                    } else {
                        await sendWhatsMessage(
                            phonNoId,
                            textPlainMessage({
                                toInput: shareholderNumber,
                                message: MESSAGES.error_code_buro_invalid,
                            })
                        );
                        return;
                    }
                }
            }
            // Aquí significa que valid.success === true
            // Resetemos el contador, ya que es un código correcto
            await resetFailedAttempts(shareholderNumber);

            // Revisamos si es el PRIMER o SEGUNDO ingreso correcto
            const validConfirmation = await getStatusCode(shareholderNumber);
            console.log("Valid confirmation: ", validConfirmation);
            // === PRIMER INGRESO CORRECTO ===
            if (!validConfirmation) {
                await sendWhatsMessage(
                    phonNoId,
                    textPlainMessage({
                        toInput: shareholderNumber,
                        message: MESSAGES.code_buro_success
                    })
                );
                await updateCodeStatus(shareholderNumber, parsedResponse.Code);
                await updateContactShareholderStatus(userNumber, shareholderNumber, STATUS.ERROR);
                return;
            }

            // === SEGUNDO INGRESO CORRECTO ===
            if (validConfirmation) {
                // Marcamos como "Verified" llamando a verifyCode con tercer parámetro en true
                await verifyCode(shareholderNumber, parsedResponse.Code, true);

                await endVerification(shareholderNumber);

                // Procesamos Buró
                const result = await processBuroData(userNumber, true);
                await processBlacklistData(userNumber, 60, true);

                if (!result.success) {
                    await sendWhatsMessage(
                        phonNoId,
                        textPlainMessage({
                            toInput: shareholderNumber,
                            message: MESSAGES.not_eligible_for_leasing
                        })
                    );
                    await updateConvoStatus({ userPhone: shareholderNumber, newStatus: "Nuevo Chat" });
                    await updateContactShareholderStatus(userNumber, shareholderNumber, STATUS.ERROR);
                    return;
                } else {
                    await sendWhatsMessage(
                        phonNoId,
                        textPlainMessage({
                            toInput: shareholderNumber,
                            message: MESSAGES.preapproval_success
                        })
                    );
                    // Actualizamos Buro
                    await updateBuroShareholder(userNumber, { valid: "y" });
                    // Exportamos datos y creamos PDFs
                    await exportUserData();
                    await generatePDFBuro(userNumber, true);
                    await generatePDFWithPuppeteer(userNumber, true);
                    // await updateConvoStatus({ userPhone: userNumber, newStatus: "Nuevo chat" });
                    const buro = await generatePDFBuro(userNumber);
                    if (!buro) {
                        await sendWhatsMessage(
                            phonNoId,
                            textPlainMessage({
                                toInput: userNumber,
                                message: MESSAGES.buro_pdf_error
                            })
                        );
                        await updateContactShareholderStatus(userNumber, shareholderNumber, STATUS.ERROR);
                        return;
                    }
                    await updateContactShareholderStatus(userNumber, shareholderNumber, STATUS.COMPLETADO);
                    return;
                }
            }

        } catch (error) {
            console.log(error);
            // Si falla parseo u otra cosa
            return;
        }
    }

    return

}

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
    handleContactShareholder
}