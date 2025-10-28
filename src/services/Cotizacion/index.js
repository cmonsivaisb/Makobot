const { getUserCompany, getUserMail, getUserRegimen, getUserRazon, getUserNameConfirmation, findOrCreateCotizacion, updateUserMail, updateUserRegimen, updateUserCompany, updateUserRazon, fetchCategorias, updateCotizacionCategoria, updateCotizacion, closeCotizacion, updateUserNameConfirmation, updateUserName, clearCotizacionFields } = require("../../controllers/cotizacion.controller");
const { createCotizacionProducto, getProductosByCotizacion, updateCotizacionProducto, deleteCotizacionProducto, completarProductos, getResumenProductos } = require("../../controllers/cotizacionProductos.controller");
const { updateConvoStatus, getUserName } = require("../../controllers/webhook.controller");
const { textPlainMessage, listMessage, buttonMessage } = require("../../helpers/messagesFormats");
const { generatePDF } = require("../../helpers/pdfmaker");
const { createQuotationEmail, sendEmail } = require("../../helpers/mailSender");
const { getSaptivaAIResponse } = require("../../utils/saptiva_api");
const { sendWhatsMessage, sendTypingIndicator } = require("../../utils/whatsappEndpoints");
const { generateCotizacionContext, sendDocumentBuffer } = require("./helpers");
const { MESSAGES } = require("./messages");
const { CONTEXT } = require("./prompts");
const { handleRegimenSelection } = require("../../helpers/regimenSelection");

function getUserData(userNumber) {
  return Promise.all([
    getUserCompany(userNumber),
    getUserMail(userNumber),
    getUserRegimen(userNumber),
    getUserRazon(userNumber),
    getUserName(userNumber),
    getUserNameConfirmation(userNumber)
  ]);
}

/**
 * Función que maneja el proceso de cotización.
 * 
 * @param {string} userMessage - Mensaje enviado por el usuario.
 * @param {string} userNumber - Número de teléfono del usuario.
 * @param {string} phonNoId - ID del número asociado al servicio.
 * @param {object|null} parsedResponse - Respuesta parseada opcional de una interacción previa.
 * @returns {Promise<void>} - Returns a promise that resolves when the function execution completes.
 */
async function handleCotizar(userMessage, userNumber, phonNoId, parsedResponse = null, messageId = null) {

  // Si se recibe parsedResponse (inicio de cotización), se actualiza el estado y se envía mensaje de inicio.
  if (parsedResponse) {
    await updateConvoStatus({ userPhone: userNumber, newStatus: "cotizacion" });
  }

  // Obtener datos de usuario
  let [userCompany, userMail, userRegimen, userRazon, userName, userNameConfirmation] = await getUserData(userNumber);

  // Obtener o crear el objeto de cotización
  const cotizacion = await findOrCreateCotizacion(userNumber);

  // Verificar si ya existen productos en la cotización
  const productosExistentes = await getProductosByCotizacion(userNumber);
  const productosParaContexto = productosExistentes.success ? productosExistentes.productos : [];

  // Generar prompt dinámico para la cotización según los datos actuales
  let userContext = generateCotizacionContext(cotizacion, userMail, userRegimen, userCompany, userName, userNameConfirmation, productosParaContexto);
  // Si faltan datos de usuario básicos (solo nombre y email), procesar la respuesta de la IA (se espera JSON)
  if (!userMail || !userNameConfirmation || !userName) {
    // Enviar typing indicator si tenemos messageId
    if (messageId) {
      try {
        await sendTypingIndicator(phonNoId, userNumber, messageId);
      } catch (error) {
        console.error('Error sending typing indicator:', error);
      }
    }
    
    // Llamamos a la IA para intentar extraer el dato faltante
    console.time('AI Response')
    const assistantResponse = await getSaptivaAIResponse(userContext, userMessage, userNumber, use_SYSTEM_PROMPT = false);
    console.timeEnd('AI Response')
    try {
      const match = assistantResponse.match(/\{[\s\S]*\}/);
      if (!match) {
        // Si no hay JSON válido, enviar la respuesta tal cual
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

      if (!userNameConfirmation && parsedData.userName) {
        await updateUserName(userNumber, parsedData.userName);
        await updateUserNameConfirmation(userNumber);
        userNameConfirmation = true;
        await sendWhatsMessage(
          phonNoId,
          textPlainMessage({
            toInput: userNumber,
            message: MESSAGES.user_name_confirmation(parsedData.userName)
          })
        );
        return;
      }

      function isValidEmail(email) {
        // Expresión regular básica para validar emails
        const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return regex.test(email);
      }

      if (!userMail && parsedData.userMail && parsedData.userMail.trim() !== "") {
        if (isValidEmail(parsedData.userMail)) {
          await updateUserMail(userNumber, parsedData.userMail);
          userMail = parsedData.userMail;
          await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
              toInput: userNumber,
              message: `Gracias, hemos registrado tu correo como "${parsedData.userMail}". ¡Hemos terminado con el registro inicial!`
            })
          );

          // Mostrar categorías directamente después de obtener el email
          const categorias = await fetchCategorias();
          await sendWhatsMessage(
            phonNoId,
            listMessage({
              toInput: userNumber,
              sections: [
                {
                  title: 'Opciones de cotización',
                  rows: categorias.map(cat => ({
                    id: cat.title,
                    title: cat.title,
                    description: cat.description
                  }))
                }
              ],
              bodyText: MESSAGES.category_product_select,
              headerText: MESSAGES.header_select,
              footerText: MESSAGES.footer_select
            })
          );
        } else {
          await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
              toInput: userNumber,
              message: MESSAGES.user_email_error(parsedData.userMail)
            })
          );
        }
        return;
      }
    } catch (error) {
      console.log(error)
      // Si no se puede parsear el JSON, se envía el mensaje tal cual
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

  // Manejo de la categoría de la cotización
  if (!cotizacion.Categoria) {
    const categorias = await fetchCategorias();
    const input = userMessage.trim();

    const selected = categorias.find(
      cat => cat.title.toLowerCase() === input.toLowerCase()
    );

    if (selected) {
      // Guardar en BD y actualizar el objeto en memoria
      await updateCotizacionCategoria(userNumber, selected.title);
      await updateCotizacion(userNumber, { Tipo: 'Arrendamiento puro' });
      cotizacion.Categoria = selected.title;

      await sendWhatsMessage(
        phonNoId,
        textPlainMessage({
          toInput: userNumber,
          message: MESSAGES.category_confirmation(selected.title)
        })
      );

      await sendWhatsMessage(
        phonNoId,
        textPlainMessage({
          toInput: userNumber,
          message: "¿Podría indicarme el modelo y marca del equipo que desea cotizar?"
        })
      )

      return;
    }

    // Si no hubo match con ningún título, enviamos la lista de nuevo
    await sendWhatsMessage(
      phonNoId,
      listMessage({
        toInput: userNumber,
        sections: [
          {
            title: 'Opciones de cotización',
            rows: categorias.map(cat => ({
              id: cat.title,
              title: cat.title,
              description: cat.description
            }))
          }
        ],
        bodyText: MESSAGES.category_product_select,
        headerText: MESSAGES.header_select,
        footerText: MESSAGES.footer_select
      })
    );
    return;
  }

  // Usar los productos existentes ya obtenidos anteriormente
  const tieneProductos = productosExistentes.success && productosExistentes.productos.length > 0;

  // Manejo del tipo de arrendamiento
  // if (!cotizacion.Tipo) {
  //   await updateCotizacion(userNumber, { Tipo: 'Arrendamiento puro' });
  //   const normalizedMessage = userMessage.trim().toLowerCase();

  //   if (normalizedMessage === 'arrendamiento_puro') {
  //     await updateCotizacion(userNumber, { Tipo: 'Arrendamiento puro' });
  //     cotizacion.Tipo = 'Arrendamiento puro';
  //     await sendWhatsMessage(
  //       phonNoId,
  //       textPlainMessage({
  //         toInput: userNumber,
  //         message: MESSAGES.arrendamiento_puro_confirmation
  //       })
  //     );
  //   } else if (normalizedMessage === 'sale_and_lease_back') {
  //     await updateCotizacion(userNumber, { Tipo: 'Sale and lease back' });
  //     cotizacion.Tipo = 'Sale and lease back';
  //     await sendWhatsMessage(
  //       phonNoId,
  //       textPlainMessage({
  //         toInput: userNumber,
  //         message: MESSAGES.sale_and_lease_back_confirmation
  //       })
  //     );
  //   } else {
  //     await sendWhatsMessage(
  //       phonNoId,
  //       listMessage({
  //         toInput: userNumber,
  //         sections: MESSAGES.arrendamiento_type_buttons,
  //         bodyText: MESSAGES.arrendamiento_type_body,
  //         headerText: MESSAGES.arrendamiento_type_header,
  //         footerText: MESSAGES.arrendamiento_type_footer
  //       })
  //     );
  //     return;
  //   }
  // }

  try {
    // Determinar el contexto apropiado
    let userContext;
    let assistantResponse; // Declarar la variable aquí
    
    // Si tiene productos Y la cotización actual está vacía (no hay producto en proceso)
    // usar contexto de múltiples productos para detectar intenciones
    // Determinar si el usuario está proporcionando datos de producto
    const isProvidingProductData = 
      userMessage.toLowerCase().includes('marca:') ||
      userMessage.toLowerCase().includes('modelo:') ||
      userMessage.toLowerCase().includes('precio:') ||
      /precio.*\$?\d+/.test(userMessage.toLowerCase()) ||
      /\$\d+/.test(userMessage) ||
      /\d+\s*(mil|pesos?|usd|dólares?)/.test(userMessage.toLowerCase()) ||
      userMessage.toLowerCase().includes('no lo tengo') ||
      userMessage.toLowerCase().includes('no sé') ||
      userMessage.toLowerCase().includes('no lo sé') ||
      userMessage.toLowerCase().includes('no recuerdo');
      
    // Determinar si está proporcionando datos parciales (requiere recolección gradual)
    const isProvidingPartialData = 
      /\d+\s*(mil|pesos?|usd|dólares?)/.test(userMessage.toLowerCase()) || // Solo precio
      userMessage.toLowerCase().includes('no lo tengo') ||
      userMessage.toLowerCase().includes('no sé') ||
      userMessage.toLowerCase().includes('no lo sé') ||
      userMessage.toLowerCase().includes('no recuerdo');
      
    const hasCurrentProduct = cotizacion.Modelo || cotizacion.Marca || cotizacion.Precio;
      
    // Si tiene productos Y la cotización actual está vacía (no hay producto en proceso)
    // Y NO está proporcionando datos de producto parciales, usar contexto de múltiples productos
    if (tieneProductos && !hasCurrentProduct && !isProvidingPartialData) {
      userContext = CONTEXT.multiples_productos_context(productosExistentes.productos);
    } else {
      // Pasar productos existentes (si los hay) al contexto del producto actual
      const productosParaContexto = tieneProductos ? productosExistentes.productos : [];
      userContext = generateCotizacionContext(cotizacion, userMail, userRegimen, userCompany, userName, userNameConfirmation, productosParaContexto);
    }

    // Enviar typing indicator si tenemos messageId
    if (messageId) {
      try {
        await sendTypingIndicator(phonNoId, userNumber, messageId);
      } catch (error) {
        console.error('Error sending typing indicator:', error);
      }
    }

    assistantResponse = await getSaptivaAIResponse(userContext, userMessage, userNumber);
    const match = assistantResponse.match(/\{[\s\S]*\}/);
    if (!match) {
      // Si no hay JSON válido, enviar la respuesta tal cual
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

    // Si el usuario tiene productos y EXPLÍCITAMENTE dice que quiere generar cotización
    // PERO solo si no está proporcionando datos de productos
    if (tieneProductos && !isProvidingPartialData && (
        userMessage.toLowerCase().trim() === 'sí' || 
        userMessage.toLowerCase().trim() === 'si' || 
        userMessage.toLowerCase().includes('generar cotización') ||
        userMessage.toLowerCase().includes('generar cotizacion') ||
        userMessage.toLowerCase().includes('finalizar cotización') ||
        userMessage.toLowerCase().includes('finalizar cotizacion') ||
        userMessage.toLowerCase().includes('ya terminé') ||
        userMessage.toLowerCase().includes('ya termine')
      )) {
      await completarProductos(userNumber);
      return await generarCotizacionFinal(userNumber, phonNoId, userName, userMail, userCompany);
    }

    // Manejar acciones específicas para múltiples productos
    if (parsedData.action) {
      switch (parsedData.action) {
        case "agregar_productos_multiples":
          // Manejar múltiples productos en una sola respuesta
          if (parsedData.productos && Array.isArray(parsedData.productos)) {
            // Verificar que tenemos el ID de cotización
            if (!cotizacion.ID) {
              await sendWhatsMessage(
                phonNoId,
                textPlainMessage({
                  toInput: userNumber,
                  message: "Error interno. Por favor, intenta nuevamente."
                })
              );
              return;
            }

            let productosAgregados = [];
            let errores = [];

            // Procesar cada producto
            for (let i = 0; i < parsedData.productos.length; i++) {
              const producto = parsedData.productos[i];
              
              // Normalizar precio
              let precio = producto.Precio;
              if (precio) {
                const priceFloat = parseFloat(precio.replace(/,/g, ''));
                if (!isNaN(priceFloat)) {
                  precio = priceFloat.toFixed(2);
                }
              }

              const productoData = {
                categoria: producto.Categoria || cotizacion.Categoria,
                modelo: producto.Modelo || null,
                marca: producto.Marca || null,
                precio: precio,
                tipo: producto.Tipo || 'Arrendamiento puro'
              };

              const createResult = await createCotizacionProducto(userNumber, cotizacion.ID, productoData);
              
              if (createResult.success) {
                productosAgregados.push(`${producto.Marca} ${producto.Modelo} ($${precio})`);
              } else {
                errores.push(`${producto.Marca} ${producto.Modelo}`);
              }
            }

            // Enviar mensaje de resultado
            if (productosAgregados.length > 0) {
              const mensaje = errores.length > 0 
                ? `✅ Productos agregados: ${productosAgregados.join(', ')}.\n❌ Error agregando: ${errores.join(', ')}.`
                : `✅ Productos agregados exitosamente: ${productosAgregados.join(', ')}.`;

              await sendWhatsMessage(
                phonNoId,
                textPlainMessage({
                  toInput: userNumber,
                  message: `${mensaje}\n\n¿Deseas agregar más productos o generar la cotización?`
                })
              );

              await sendWhatsMessage(
                phonNoId,
                buttonMessage({
                  toInput: userNumber,
                  bodyText: "¿Qué te gustaría hacer?",
                  buttons: [
                    { id: "agregar_otro", title: "Agregar otro" },
                    { id: "generar_cotizacion", title: "Generar cotización" }
                  ]
                })
              );
            } else {
              await sendWhatsMessage(
                phonNoId,
                textPlainMessage({
                  toInput: userNumber,
                  message: "Error al agregar los productos. Por favor, intenta nuevamente."
                })
              );
            }
          } else {
            await sendWhatsMessage(
              phonNoId,
              textPlainMessage({
                toInput: userNumber,
                message: parsedData.Mensaje || "Error procesando múltiples productos."
              })
            );
          }
          return;

        case "agregar_producto":
          // Si viene del contexto de múltiples productos, limpiar la cotización para el nuevo producto
          if (tieneProductos && !hasCurrentProduct) {
            await clearCotizacionFields(userNumber);
            cotizacion.Modelo = null;
            cotizacion.Marca = null;
            cotizacion.Precio = null;
          }
          
          // Si tenemos datos completos del nuevo producto en la respuesta, guardarlo directamente
          // Un producto está completo cuando tiene precio, tipo y (marca/modelo presentes O "Por definir")
          const tienePrecios = parsedData.Precio && parsedData.Precio !== null && parsedData.Precio !== "";
          const tieneTipo = parsedData.Tipo && parsedData.Tipo !== null && parsedData.Tipo !== "";
          const tieneMarca = (parsedData.Marca && parsedData.Marca !== null && parsedData.Marca !== "") || parsedData.Marca === "Por definir";
          const tieneModelo = (parsedData.Modelo && parsedData.Modelo !== null && parsedData.Modelo !== "") || parsedData.Modelo === "Por definir";
          
          if (tienePrecios && tieneTipo && tieneMarca && tieneModelo) {
            // Verificar que tenemos el ID de cotización
            if (!cotizacion.ID) {
              await sendWhatsMessage(
                phonNoId,
                textPlainMessage({
                  toInput: userNumber,
                  message: "Error interno. Por favor, intenta nuevamente."
                })
              );
              return;
            }

            // Normalizar precio
            let precio = null;
            if (parsedData.Precio && parsedData.Precio !== 'Por definir') {
              const priceFloat = parseFloat(parsedData.Precio.replace(/,/g, ''));
              if (!isNaN(priceFloat) && priceFloat > 0) {
                precio = priceFloat.toFixed(2);
              }
            }

            // Crear el nuevo producto
            const productoData = {
              categoria: parsedData.Categoria || cotizacion.Categoria,
              modelo: parsedData.Modelo || null,
              marca: parsedData.Marca || null,
              precio: precio,
              tipo: parsedData.Tipo || 'Arrendamiento puro'
            };

            const createResult = await createCotizacionProducto(userNumber, cotizacion.ID, productoData);
            
            if (createResult.success) {
              
              await sendWhatsMessage(
                phonNoId,
                textPlainMessage({
                  toInput: userNumber,
                  message: `*Producto agregado exitosamente*\n\n¿Deseas agregar otro producto o generar la cotización con todos los productos actuales?`
                })
              );

              await sendWhatsMessage(
                phonNoId,
                buttonMessage({
                  toInput: userNumber,
                  bodyText: "¿Qué te gustaría hacer?",
                  buttons: [
                    { id: "agregar_otro", title: "Agregar otro" },
                    { id: "generar_cotizacion", title: "Generar cotización" }
                  ]
                })
              );
            } else {
              console.error("Error creando nuevo producto:", createResult.error);
              await sendWhatsMessage(
                phonNoId,
                textPlainMessage({
                  toInput: userNumber,
                  message: "Error al agregar el producto. Por favor, intenta nuevamente."
                })
              );
            }
          } else {
            // Si no tenemos datos completos, solo enviar el mensaje para pedir más información
            await sendWhatsMessage(
              phonNoId,
              textPlainMessage({
                toInput: userNumber,
                message: parsedData.Mensaje || "Perfecto, vamos a agregar otro producto. ¿Podrías indicarme los detalles del nuevo producto?"
              })
            );
          }
          return;

        case "modificar_producto":
          const updateResult = await updateCotizacionProducto(parsedData.producto_id, {
            [parsedData.campo]: parsedData.valor
          });
          
          await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
              toInput: userNumber,
              message: updateResult.success ? parsedData.Mensaje : "Error al actualizar el producto."
            })
          );
          return;

        case "eliminar_producto":
          const deleteResult = await deleteCotizacionProducto(parsedData.producto_id);
          
          await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
              toInput: userNumber,
              message: deleteResult.success ? parsedData.Mensaje : "Error al eliminar el producto."
            })
          );
          return;

        case "finalizar_cotizacion":
          await completarProductos(userNumber);
          return await generarCotizacionFinal(userNumber, phonNoId, userName, userMail, userCompany);
      }
    }

    // Manejar datos de producto individual
    if (parsedData.Modelo || parsedData.Marca || parsedData.Precio || parsedData.Tipo) {
      if (parsedData?.Precio) {
        const price = parseFloat(parsedData.Precio.replace(/,/g, ''));
        if (!isNaN(price)) {
          parsedData.Precio = price.toFixed(2);
        } else {
          parsedData.Precio = null;
        }
      }

      // Un producto está completo cuando tiene:
      // - Precio (obligatorio)
      // - Tipo (obligatorio) 
      // - Marca Y Modelo (ambos presentes O ambos "Por definir")
      const tienePrecios = parsedData.Precio && parsedData.Precio !== null && parsedData.Precio !== "";
      const tieneTipo = parsedData.Tipo && parsedData.Tipo !== null && parsedData.Tipo !== "";
      const tieneMarca = (parsedData.Marca && parsedData.Marca !== null && parsedData.Marca !== "") || parsedData.Marca === "Por definir";
      const tieneModelo = (parsedData.Modelo && parsedData.Modelo !== null && parsedData.Modelo !== "") || parsedData.Modelo === "Por definir";
      
      const isComplete = tienePrecios && tieneTipo && tieneMarca && tieneModelo;
      
      if (isComplete) {
        // Verificar que tenemos el ID de cotización
        if (!cotizacion.ID) {
          console.error("Error: No se encontró ID de cotización", cotizacion);
          await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
              toInput: userNumber,
              message: "Error interno. Por favor, intenta nuevamente."
            })
          );
          return;
        }

        // Crear producto completo
        const productoData = {
          categoria: parsedData.Categoria || cotizacion.Categoria,
          modelo: parsedData.Modelo || cotizacion.Modelo || null,
          marca: parsedData.Marca || cotizacion.Marca || null,
          precio: parsedData.Precio || null,
          tipo: parsedData.Tipo || 'Arrendamiento puro',
        };

        const createResult = await createCotizacionProducto(userNumber, cotizacion.ID, productoData);
        
        if (createResult.success) {
          await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
              toInput: userNumber,
              message: "*Producto agregado exitosamente*\n\n¿Deseas agregar otro producto o generar la cotización con los productos actuales?"
            })
          );

          await sendWhatsMessage(
            phonNoId,
            buttonMessage({
              toInput: userNumber,
              bodyText: "¿Qué te gustaría hacer?",
              buttons: [
                { id: "agregar_otro", title: "Agregar otro" },
                { id: "generar_cotizacion", title: "Generar cotización" }
              ]
            })
          );
        } else {
          await sendWhatsMessage(
            phonNoId,
            textPlainMessage({
              toInput: userNumber,
              message: "Error al agregar el producto. Por favor, intenta nuevamente."
            })
          );
        }
      } else {
        // Producto incompleto, actualizar cotización temporal y pedir datos faltantes
        await updateCotizacion(userNumber, parsedData);
        await sendWhatsMessage(
          phonNoId,
          textPlainMessage({
            toInput: userNumber,
            message: parsedData.Mensaje || MESSAGES.missing_data
          })
        );
      }
    } else {
      await sendWhatsMessage(
        phonNoId,
        textPlainMessage({
          toInput: userNumber,
          message: parsedData.message ? parsedData.message : parsedData.Mensaje
        })
      );
    }
  } catch (e) {
    console.error(e)
    await sendWhatsMessage(
      phonNoId,
      textPlainMessage({
        toInput: userNumber,
        message: MESSAGES.error_general
      })
    );
  }
}

// Función para generar cotización final con múltiples productos
async function generarCotizacionFinal(userNumber, phonNoId, userName, userMail, userCompany) {
  try {
    console.log("Generando cotización final para:", userNumber);
    const resumen = await getResumenProductos(userNumber);
    
    console.log("Resultado de getResumenProductos:", resumen);
    
    if (!resumen.success || resumen.productos.length === 0) {
      console.log("No hay productos para generar cotización");
      await sendWhatsMessage(
        phonNoId,
        textPlainMessage({
          toInput: userNumber,
          message: "No hay productos para generar la cotización. Por favor, agrega al menos un producto."
        })
      );
      return;
    }

    await sendWhatsMessage(
      phonNoId,
      textPlainMessage({
        toInput: userNumber,
        message: MESSAGES.cotizacion_confirmation
      })
    );

    // Generar PDF con múltiples productos
    let pdfBuffer;
    try {
      pdfBuffer = await generatePDF({
        convoId: userNumber,
        client_name: userName,
        company_name: userCompany || "", // Usar string vacío si no hay empresa
        productos: resumen.productos,
        total_with_iva: resumen.total,
        cantidad_productos: resumen.cantidad_total
      });
      console.log("PDF con múltiples productos generado exitosamente.");
    } catch (err) {
      console.error("Error al generar PDF:", err);
      await sendWhatsMessage(phonNoId, textPlainMessage({
        toInput: userNumber,
        message: MESSAGES.cotizacion_pdf_error
      }));
      return;
    }

    const filename = `Cotizacion_${userName}.pdf`;
    const sent = await sendDocumentBuffer(phonNoId, userNumber, pdfBuffer, filename);
    if (!sent) {
      await sendWhatsMessage(phonNoId, textPlainMessage({
        toInput: userNumber,
        message: MESSAGES.cotizacion_send_error
      }));
    }

    // Enviar por email
    try {
      const emailContent = await createQuotationEmail(userName, pdfBuffer);
      const emailSent = await sendEmail({
        to: userMail,
        subject: emailContent.subject,
        html: emailContent.message,
        attachments: [
          {
            filename: filename,
            content: pdfBuffer,
          },
        ],
      });

      if (emailSent) {
        console.log("Correo con múltiples productos enviado correctamente.");
      } else {
        console.log("Error al enviar el correo.");
      }
    } catch (error) {
      console.error("Error en el flujo de envío de correo:", error);
    }

    // Mensaje final con opciones para nueva cotización o preaprobación
    await sendWhatsMessage(
      phonNoId,
      textPlainMessage({
        toInput: userNumber,
        message: MESSAGES.preaprobacion
      })
    );

    // Cambiar el status a un estado especial para manejar la respuesta
    await updateConvoStatus({ userPhone: userNumber, newStatus: "post_cotizacion" });

    // NO cambiar el status automáticamente, esperar respuesta del usuario
    await closeCotizacion(userNumber);

  } catch (error) {
    console.error("Error generando cotización final:", error);
    await sendWhatsMessage(
      phonNoId,
      textPlainMessage({
        toInput: userNumber,
        message: "Error al generar la cotización. Por favor, intenta nuevamente."
      })
    );
  }
}

// Manejar respuestas de botones para múltiples productos
async function handleProductButtons(userMessage, userNumber, phonNoId) {
  if (userMessage === "agregar_otro") {
    await sendWhatsMessage(
      phonNoId,
      textPlainMessage({
        toInput: userNumber,
        message: "Perfecto, vamos a agregar otro producto. ¿Podrías indicarme los detalles del nuevo producto (marca, modelo, precio)?"
      })
    );
    return true;
  } else if (userMessage === "generar_cotizacion") {
    const [userCompany, userMail, , , userName] = await getUserData(userNumber);
    await completarProductos(userNumber);
    await generarCotizacionFinal(userNumber, phonNoId, userName, userMail, userCompany);
    return true;
  }
  return false;
}

// Manejar respuestas post-cotización
async function handlePostCotizacion(userMessage, userNumber, phonNoId) {
  try {
    // Usar el contexto específico para post-cotización
    const assistantResponse = await getSaptivaAIResponse(CONTEXT.post_cotizacion_context, userMessage, userNumber);
    
    // Parsear la respuesta del LLM
    const match = assistantResponse.match(/\{[\s\S]*\}/);
    if (match) {
      const parsedResponse = JSON.parse(match[0]);
      
      if (parsedResponse.action === "iniciar_preaprobacion") {
        // Cambiar estado a buro para iniciar el flujo de evaluación
        await updateConvoStatus({ userPhone: userNumber, newStatus: "buro" });
        
        // Enviar mensaje inicial de preaprobación
        await sendWhatsMessage(phonNoId, textPlainMessage({
          toInput: userNumber,
          message: "¡Perfecto! Vamos a iniciar el proceso de preaprobación. Te guiaremos paso a paso para obtener tu aprobación de arrendamiento."
        }));
        
        // Directamente llamar a la selección de régimen
        await handleRegimenSelection("", userNumber, phonNoId);
        return true;
        
      } else if (parsedResponse.action === "nueva_cotizacion") {
        // Cambiar estado a cotización y limpiar datos anteriores
        await updateConvoStatus({ userPhone: userNumber, newStatus: "cotizacion" });
        await clearCotizacionFields(userNumber);
        
        // Mostrar categorías disponibles
        const categorias = await fetchCategorias();
        if (categorias.success) {
          const sections = [{
            title: "Categorías disponibles",
            rows: categorias.data.map((categoria, index) => ({
              id: `categoria_${categoria.ID}`,
              title: categoria.Nombre,
              description: categoria.Descripcion || "Selecciona esta categoría"
            }))
          }];

          await sendWhatsMessage(phonNoId, textPlainMessage({
            toInput: userNumber,
            message: parsedResponse.mensaje || "¡Excelente! Vamos a generar una nueva cotización."
          }));

          await sendWhatsMessage(
            phonNoId,
            listMessage({
              toInput: userNumber,
              bodyText: "Selecciona la categoría de equipo que deseas arrendar:",
              sections
            })
          );
        } else {
          await sendWhatsMessage(phonNoId, textPlainMessage({
            toInput: userNumber,
            message: "Error al cargar las categorías. Por favor, intenta nuevamente."
          }));
        }
        return true;
      }
    }
    
    // Si no se pudo parsear o no hay acción, enviar respuesta directa
    await sendWhatsMessage(phonNoId, textPlainMessage({
      toInput: userNumber,
      message: assistantResponse
    }));
    return true;
    
  } catch (error) {
    console.error("Error en handlePostCotizacion:", error);
    await sendWhatsMessage(phonNoId, textPlainMessage({
      toInput: userNumber,
      message: "Por favor, indica si quieres iniciar la preaprobación o generar una nueva cotización."
    }));
    return false;
  }
}

module.exports = {
  handleCotizar,
  handleProductButtons,
  handlePostCotizacion,
  generarCotizacionFinal
};