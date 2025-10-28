const { isBuroDataValid, updateBuro, findOrCreateVerificationCode, verifyCode, increaseFailedAttempts, resetFailedAttempts, getStatusCode, updateCodeStatus, ongoingOnboarding } = require("../../../controllers/buro.controller");
const { getUserMail, getUserCompany } = require("../../../controllers/cotizacion.controller");
const { findOrCreateBuro, updateConvoStatus, getUserName, endVerification } = require("../../../controllers/webhook.controller");
const { isAddressComplete } = require("../../../helpers/addressValidator");
const { validateAddress, extractAddressInfo, extractFullAddressInfo, validateAddressCompleteness, formatAddress } = require("../../../helpers/sepomexValidator");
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
const { generatePMBuroContext, isValidPMRFC } = require("../helpers");
const { handleBuroShareholder } = require("./pm_shareholder")
const { MESSAGES } = require("../messages");

/**
 * Función que maneja el proceso de buro.
 * 
 * @param {string} userMessage - Mensaje enviado por el usuario.
 * @param {string} userNumber - Número de teléfono del usuario.
 * @param {string} phonNoId - ID del número asociado al servicio.
 * @param {object|null} parsedResponse - Respuesta parseada opcional de una interacción previa.
 * @param {string|null} messageId - ID del mensaje del usuario para typing indicators.
 * @returns {Promise<void>} - Returns a promise that resolves when the function execution completes.
 */
async function handleBuroPM(userMessage, userNumber, phonNoId, parsedResponse = null, messageId = null) {
  const buro = await findOrCreateBuro(userNumber);
  const valid = await isBuroDataValid(userNumber);

  if (valid) {
    await sendWhatsMessage(
      phonNoId,
      textPlainMessage({
        toInput: userNumber,
        message: MESSAGES.already_has_buro_history
      })
    );
    await updateConvoStatus({ userPhone: userNumber, newStatus: "buro_accionista" });
    await handleBuroShareholder(userMessage, userNumber, phonNoId, "Qué más se necesita para continuar con el proceso?");
    return;
  }

  const { Name, RFC, HomeAddress, MailValidated, TermsAccepted, Mail } = buro;
  const userMail = await getUserMail(userNumber);
  const companyName = await getUserCompany(userNumber);

  if (!Name && companyName) {
    buro.Name = companyName;
  }

  if (parsedResponse) {
    await updateConvoStatus({ userPhone: userNumber, newStatus: "buro" });
    const responseMessage = textPlainMessage({
      toInput: userNumber,
      message: parsedResponse.message || parsedResponse
    });
    await sendWhatsMessage(phonNoId, responseMessage);
    if (!TermsAccepted) {
      // Send the button message
      await sendWhatsMessage(
        phonNoId,
        buttonMessage({
          toInput: userNumber,
          bodyText: MESSAGES.terms_and_conditions,
          buttons: [
            { id: 'Aceptar', title: 'Aceptar' },
            { id: 'NoAceptar', title: 'No aceptar' }
          ]
        })
      );
      return;
    }
  }

  const userContext = generatePMBuroContext(buro, userMail);
  
  // Enviar typing indicator antes de procesar con IA
  if (messageId) {
    try {
      await sendTypingIndicator(phonNoId, userNumber, messageId);
    } catch (error) {
      console.error('Error sending typing indicator in Buro PM:', error);
    }
  }
  
  const assistantResponse = await getSaptivaAIResponse(userContext, userMessage, userNumber);
  console.log("assistantResponse", assistantResponse)
  if (!TermsAccepted || TermsAccepted == "Denied") {
    try {
      // Try parsing the assistantResponse as JSON
      const match = assistantResponse.match(/\{[\s\S]*\}/);
      if (!match) {
        // Si no hay JSON, enviar respuesta tal como está
        await sendWhatsMessage(
          phonNoId,
          textPlainMessage({
            toInput: userNumber,
            message: assistantResponse
          })
        );
        return;
      }
      
      const parsedResponse = JSON.parse(match[0]);

      if (parsedResponse?.TermsAccepted) {
        if (parsedResponse.TermsAccepted == "Denied") {

          await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
              toInput: userNumber,
              message: MESSAGES.terms_not_accepted
            })
          );

          await updateConvoStatus({ userPhone: userNumber, newStatus: "Nuevo Chat" });
          return;
        }
        await updateBuro(userNumber, parsedResponse);
        if (!companyName) {
          await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
              toInput: userNumber,
              message: MESSAGES.company_name
            })
          );
        }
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

  // Manejar caso especial: dirección validada con Sepomex pero falta calle
  if (buro.HomeAddress && buro.HomeAddress.includes('[PENDIENTE]')) {
    // Extraer posible información de calle del mensaje del usuario
    const streetInfo = userMessage.trim();
    
    // Si parece ser información de calle (contiene números o palabras como "calle", "avenida", etc.)
    if (streetInfo.match(/\b(\d+|calle|avenida|av|blvd|boulevard|privada|priv)\b/i)) {
      // Actualizar la dirección reemplazando "[PENDIENTE]" con la información de calle
      const currentAddress = buro.HomeAddress;
      const updatedAddress = currentAddress.replace('Calle [PENDIENTE]', streetInfo);
      
      await updateBuro(userNumber, { 
        HomeAddress: updatedAddress
      });
      
      await sendWhatsMessage(
        phonNoId,
        textPlainMessage({
          toInput: userNumber,
          message: `*Dirección de la empresa registrada:*\n${updatedAddress}\n\n¡Perfecto! La dirección de la empresa ha sido validada y registrada correctamente.`
        })
      );
      
      // Recargar datos del buró después de la actualización
      const updatedBuro = await findOrCreateBuro(userNumber);
      const { Name: updatedName, RFC: updatedRFC, HomeAddress: updatedHomeAddress } = updatedBuro;
      
      // Verificar si ahora todos los datos están completos
      if (updatedName && updatedRFC && updatedHomeAddress && !updatedHomeAddress.includes('[PENDIENTE]')) {
        // Continuar con el flujo de validación de email
        if (userMail) {
          await sendWhatsMessage(
            phonNoId,
            buttonMessage({
              toInput: userNumber,
              bodyText: MESSAGES.send_code(userMail),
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
              message: MESSAGES.send_mail
            })
          );
          return;
        }
      }
    } else {
      // Si no parece información de calle, pedirla específicamente
      await sendWhatsMessage(
        phonNoId,
        textPlainMessage({
          toInput: userNumber,
          message: "Por favor, proporciona el nombre de la calle y número del domicilio fiscal de la empresa. Por ejemplo: 'Calle Morelos 123' o 'Avenida Juárez 456'."
        })
      );
      return;
    }
  }

  if (!Name || !RFC || !HomeAddress) {
    try {
      const match = assistantResponse.match(/\{[\s\S]*\}/);
      if (!match) {
        // Si no hay JSON en la respuesta, enviar el mensaje tal como está
        await sendWhatsMessage(
          phonNoId,
          textPlainMessage({
            toInput: userNumber,
            message: assistantResponse
          })
        );
        return;
      }
      
      const parsedData = JSON.parse(match[0]);

      if (parsedData.RFC) {
        if (!isValidPMRFC(parsedData.RFC)) {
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
        parsedData.HomeAddress
      ) {
        if (parsedData.HomeAddress) {
          // Intentar extraer información completa de la dirección
          const fullAddressInfo = extractFullAddressInfo(parsedData.HomeAddress);
          
          // Si tiene dirección completa (calle, colonia, código postal)
          if (fullAddressInfo.hasFullAddress) {
            console.log(`Validando dirección completa PM con Sepomex: ${fullAddressInfo.colony}, ${fullAddressInfo.zipCode}`);
            
            const sepomexResult = await validateAddress(fullAddressInfo.colony, fullAddressInfo.zipCode);
            
            if (sepomexResult.success) {
              // Construir dirección completa con datos validados de Sepomex
              const validatedAddress = `${fullAddressInfo.street}, ${sepomexResult.data.colonia}, ${sepomexResult.data.municipio}, ${sepomexResult.data.estado}, ${sepomexResult.data.codigoPostal}`;
              
              // Actualizar con la dirección completa validada
              parsedData.HomeAddress = validatedAddress;
              
              // Enviar confirmación al usuario
              await sendWhatsMessage(
                phonNoId,
                textPlainMessage({
                  toInput: userNumber,
                  message: `✅ **Dirección de la empresa validada y registrada:**\n${validatedAddress}\n\n${formatAddress(sepomexResult.data)}`
                })
              );
              
              // Actualizar datos con la dirección completa
              await updateBuro(userNumber, parsedData);
              
              // Verificar si todos los datos están completos ahora
              const { Name, RFC } = parsedData;
              const currentBuro = await findOrCreateBuro(userNumber);
              const isComplete = (Name || currentBuro.Name) && (RFC || currentBuro.RFC) && parsedData.HomeAddress;
              
              if (isComplete) {
                const userMail = await getUserMail(userNumber);
                if (userMail) {
                  await sendWhatsMessage(
                    phonNoId,
                    buttonMessage({
                      toInput: userNumber,
                      bodyText: MESSAGES.send_code(userMail),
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
                      message: MESSAGES.get_user_email
                    })
                  );
                  return;
                }
              } else {
                await sendWhatsMessage(
                  phonNoId,
                  textPlainMessage({
                    toInput: userNumber,
                    message: parsedData.Message || "¡Perfecto! ¿Qué otro dato de la empresa necesitas proporcionar?"
                  })
                );
                return;
              }
            } else {
              // Si Sepomex falla con dirección completa, usar validación tradicional
              console.log('Sepomex falló con dirección completa PM, usando validación tradicional');
              const isCompleteAddress = isAddressComplete(parsedData.HomeAddress);
              if (!isCompleteAddress) {
                await sendWhatsMessage(
                  phonNoId,
                  textPlainMessage({
                    toInput: userNumber,
                    message: `${sepomexResult.message}\n\n${MESSAGES.no_valid_address}`
                  })
                );
                return;
              } else {
                // La dirección está completa aunque Sepomex falló, procesar normalmente
                console.log('Dirección completa detectada');
                
                // Enviar confirmación al usuario con la dirección proporcionada
                await sendWhatsMessage(
                  phonNoId,
                  textPlainMessage({
                    toInput: userNumber,
                    message: `*Dirección registrada:*\n${parsedData.HomeAddress}\n\n✅ Tu dirección ha sido guardada correctamente.`
                  })
                );
                
                // Actualizar datos con la dirección completa
                await updateBuro(userNumber, parsedData);
                
                // Verificar si todos los datos están completos ahora
                const { CompanyName, RFC, CompanyAddress } = parsedData;
                const currentBuro = await findOrCreateBuro(userNumber);
                const isComplete = (CompanyName || currentBuro.CompanyName) && (RFC || currentBuro.RFC) && parsedData.HomeAddress && (CompanyAddress || currentBuro.CompanyAddress);
                
                if (isComplete) {
                  const userMail = await getUserMail(userNumber);
                  if (userMail) {
                    await sendWhatsMessage(
                      phonNoId,
                      buttonMessage({
                        toInput: userNumber,
                        bodyText: MESSAGES.send_code(userMail),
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
                        message: MESSAGES.send_mail
                      })
                    );
                    return;
                  }
                } else {
                  await sendWhatsMessage(
                    phonNoId,
                    textPlainMessage({
                      toInput: userNumber,
                      message: parsedData.Message || "¡Perfecto! ¿Qué otro dato necesitas proporcionar?"
                    })
                  );
                  return;
                }
              }
            }
          } 
          // Si solo tiene calle y código postal (sin colonia)
          else if (fullAddressInfo.street && fullAddressInfo.zipCode && !fullAddressInfo.colony) {
            console.log(`Dirección parcial detectada PM - solo calle y CP: ${fullAddressInfo.street}, ${fullAddressInfo.zipCode}`);
            
            // Usar la función de validación para obtener el mensaje apropiado
            const validation = validateAddressCompleteness(fullAddressInfo);
            
            await sendWhatsMessage(
              phonNoId,
              textPlainMessage({
                toInput: userNumber,
                message: `${validation.message}\n\nTienes: "${fullAddressInfo.street}" y código postal "${fullAddressInfo.zipCode}". \n\nPor ejemplo: "${fullAddressInfo.street}, Centro, ${fullAddressInfo.zipCode}"`
              })
            );
            return;
          }
          // Si solo tiene colonia y código postal (sin calle)
          else if (fullAddressInfo.colony && fullAddressInfo.zipCode && !fullAddressInfo.street) {
            console.log(`Validando dirección parcial PM con Sepomex: ${fullAddressInfo.colony}, ${fullAddressInfo.zipCode}`);
            
            const sepomexResult = await validateAddress(fullAddressInfo.colony, fullAddressInfo.zipCode);
            
            if (sepomexResult.success) {
              // Construir dirección con marcador PENDIENTE
              const validatedAddress = `Calle [PENDIENTE], ${sepomexResult.data.colonia}, ${sepomexResult.data.municipio}, ${sepomexResult.data.estado}, ${sepomexResult.data.codigoPostal}`;
              
              // Actualizar con la dirección validada
              parsedData.HomeAddress = validatedAddress;
              
              // Enviar confirmación al usuario
              await sendWhatsMessage(
                phonNoId,
                textPlainMessage({
                  toInput: userNumber,
                  message: `${formatAddress(sepomexResult.data)}\n\nPor favor, proporciona el nombre de la calle y número de la empresa para completar la dirección.`
                })
              );
              
              // Actualizar datos con la dirección que incluye [PENDIENTE]
              await updateBuro(userNumber, parsedData);
              return;
            } else {
              // Si Sepomex falla, usar validación tradicional
              console.log('Sepomex falló para PM, usando validación tradicional');
              const isCompleteAddress = isAddressComplete(parsedData.HomeAddress);
              if (!isCompleteAddress) {
                await sendWhatsMessage(
                  phonNoId,
                  textPlainMessage({
                    toInput: userNumber,
                    message: `${sepomexResult.message}\n\n${MESSAGES.no_valid_address}`
                  })
                );
                return;
              } else {
                // La dirección está completa aunque Sepomex falló, procesar normalmente
                console.log('Dirección completa detectada');

                // Enviar confirmación al usuario con la dirección proporcionada
                await sendWhatsMessage(
                  phonNoId,
                  textPlainMessage({
                    toInput: userNumber,
                    message: `*Dirección registrada:*\n${parsedData.HomeAddress}\n\n✅ Tu dirección ha sido guardada correctamente.`
                  })
                );
                
                // Actualizar datos con la dirección completa
                await updateBuro(userNumber, parsedData);
                
                // Verificar si todos los datos están completos ahora
                const { CompanyName, RFC, CompanyAddress } = parsedData;
                const currentBuro = await findOrCreateBuro(userNumber);
                const isComplete = (CompanyName || currentBuro.CompanyName) && (RFC || currentBuro.RFC) && parsedData.HomeAddress && (CompanyAddress || currentBuro.CompanyAddress);
                
                if (isComplete) {
                  const userMail = await getUserMail(userNumber);
                  if (userMail) {
                    await sendWhatsMessage(
                      phonNoId,
                      buttonMessage({
                        toInput: userNumber,
                        bodyText: MESSAGES.send_code(userMail),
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
                        message: MESSAGES.send_mail
                      })
                    );
                    return;
                  }
                } else {
                  await sendWhatsMessage(
                    phonNoId,
                    textPlainMessage({
                      toInput: userNumber,
                      message: parsedData.Message || "¡Perfecto! ¿Qué otro dato necesitas proporcionar?"
                    })
                  );
                  return;
                }
              }
            }
          } 
          // Si no tiene información suficiente para Sepomex, usar validación tradicional
          else {
            const isCompleteAddress = isAddressComplete(parsedData.HomeAddress);
            if (!isCompleteAddress) {
              await sendWhatsMessage(
                phonNoId,
                textPlainMessage({
                  toInput: userNumber,
                  message: MESSAGES.no_valid_address + "Puedes proporcionarme la dirección completa de tu empresa como: 'Calle Morelos 123, Guadalupe, 48900' para validarla automáticamente."
                })
              );
              return;
            }
          }
        }

        await updateBuro(userNumber, parsedData);

        // Check if all required fields are complete
        const isComplete =
          parsedData.Name &&
          parsedData.RFC &&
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
        if (!userMail) {
          await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
              toInput: userNumber,
              message: MESSAGES.get_user_email
            })
          );
          return;
        }
        // Notify the user that the buro process is complete
        await sendWhatsMessage(
          phonNoId,
          buttonMessage({
            toInput: userNumber,
            bodyText: MESSAGES.send_code(userMail),
            buttons: [
              { id: 'Quiero_Usar_El_Mismo_Correo', title: 'Correcto' },
              { id: 'Quiero_Usar_Otro_Correo', title: 'Modificar' }
            ]
          })
        );
        return;
      }
    } catch (e) {
      console.log(e)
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

  if (!Mail) {
    try {
      // Try parsing the assistantResponse as JSON
      console.log(assistantResponse)
      const match = assistantResponse.match(/\{[\s\S]*\}/);
      if (!match) {
        // Si no hay JSON, enviar respuesta tal como está
        await sendWhatsMessage(
          phonNoId,
          textPlainMessage({
            toInput: userNumber,
            message: assistantResponse
          })
        );
        return;
      }
      
      const parsedResponse = JSON.parse(match[0]);
      console.log(parsedResponse)
      if (!parsedResponse.Mail) {
        await sendWhatsMessage(
          phonNoId,
          textPlainMessage({
            toInput: userNumber,
            message: parsedResponse.Message
          })
        );
        return;
      }
      await updateBuro(userNumber, parsedResponse);
      await sendWhatsMessage(
        phonNoId,
        textPlainMessage({
          toInput: userNumber,
          message: MESSAGES.enter_email_code
        })
      );

      const verification = await findOrCreateVerificationCode(userNumber);

      //Send code
      const emailContent = await createCodeValidationEmail(verification.Code, Name);

      // Send the email
      const emailSent = await sendEmail({
        to: parsedResponse.Mail,
        subject: emailContent.subject,
        html: emailContent.message,
      });

      if (emailSent) {
        console.log('Validation email sent successfully.');
      } else {
        console.log('Failed to send validation email.');
      }

      return;
    } catch (error) {
      console.log(error)

      // If parsing fails, treat as a plain message
      await sendWhatsMessage(
        phonNoId,
        textPlainMessage({
          toInput: userNumber,
          message: MESSAGES.error_general
        })
      );
      return;
    }
  }

  if (!MailValidated) {
    try {
      const match = assistantResponse.match(/\{[\s\S]*\}/);
      if (!match) {
        await sendWhatsMessage(
          phonNoId,
          textPlainMessage({
            toInput: userNumber,
            message: MESSAGES.enter_code_buro,
          })
        );
        return;
      }
      
      if (!match) {
        // Si no hay JSON, enviar respuesta tal como está
        await sendWhatsMessage(
          phonNoId,
          textPlainMessage({
            toInput: userNumber,
            message: assistantResponse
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

      // === PRIMER INGRESO CORRECTO ===
      if (!validConfirmation) {
        await sendWhatsMessage(
          phonNoId,
          textPlainMessage({
            toInput: userNumber,
            message: MESSAGES.code_buro_success
          })
        );
        // Cambiamos status para que sepa que vamos por la segunda confirmación
        await updateCodeStatus(userNumber, parsedResponse.Code);
        return;
      }

      // === SEGUNDO INGRESO CORRECTO ===
      if (validConfirmation) {
        // Marcamos como "Verified" llamando a verifyCode con tercer parámetro en true
        await verifyCode(userNumber, parsedResponse.Code, true);

        await endVerification(userNumber);

        // Procesamos Buró
        const result = await processBuroData(userNumber);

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
          // Actualizamos Buro
          await updateBuro(userNumber, { valid: "y" });
          // Exportamos datos y creamos PDFs
          await exportUserData();
          await updateConvoStatus({ userPhone: userNumber, newStatus: "buro_accionista" });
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
          await handleBuroShareholder(userMessage, userNumber, phonNoId, "Qué más se necesita para continuar con el proceso?");
          return;
        }
      }

    } catch (error) {
      console.log(error);
      // Si falla parseo u otra cosa
      return;
    }
  }
}

module.exports = {
  handleBuroPM,
};