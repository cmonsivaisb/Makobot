const { documentMessageById } = require("../../helpers/messagesFormats");
const { sendWhatsMessage, saveMedia } = require("../../utils/whatsappEndpoints");
const { CONTEXT } = require("./prompts");

/**
 * Genera un contexto dinámico para la cotización según los datos actuales.
 * 
 * @param {Object} cotizacion - Objeto de cotización actual.
 * @param {string} userMail - Correo electrónico del usuario.
 * @param {string} userRegimen - Régimen fiscal del usuario.
 * @param {string} userCompany - Empresa del usuario.
 * @param {string} userName - Nombre del usuario.
 * @param {boolean} userNameConfirmation - Bandera que indica si se confirmó el nombre del usuario.
 * @param {Array} productosExistentes - Array de productos ya agregados a la cotización.
 * @returns {string} Contexto dinámico para la cotización.
 */
const generateCotizacionContext = (cotizacion, userMail, userRegimen, userCompany, userName, userNameConfirmation, productosExistentes = []) => {

    if (!userName) {
      return CONTEXT.user_name_confirmation;
    }

    if (!userNameConfirmation) {
      return CONTEXT.user_name_confirmation;
    }
  
    if (!userMail) {
      return CONTEXT.user_email_confirmation;
    }
  
    const { Categoria, Modelo, Marca, Precio, Tipo } = cotizacion;
  
    // Si ya hay productos existentes, usar el contexto de múltiples productos
    if (productosExistentes && productosExistentes.length > 0) {
      return CONTEXT.multiples_productos_context(productosExistentes);
    }
    
    // Pasar los productos existentes al contexto normal
    const context = CONTEXT.cotizacion_context({ Categoria, Modelo, Marca, Precio, Tipo, productos: productosExistentes });
    return context;
};

/**
 * Envía un documento (PDF) por WhatsApp.
 * 
 * @param {string} phonNoId - ID del número asociado al servicio.
 * @param {string} userNumber - Número de teléfono del usuario.
 * @param {Buffer} pdfBuffer - Buffer del documento PDF.
 * @param {string} filename - Nombre del archivo.
 * @returns {Promise<boolean>} - Retorna true si el envío es exitoso, false en caso de error.
 */
async function sendDocumentBuffer(phonNoId, userNumber, pdfBuffer, filename) {
    try {
      // Llamar a saveMedia pasando el Buffer directamente
      const fileId = await saveMedia({
        phonNumId: phonNoId,
        fileBuffer: pdfBuffer,
        filename,
        mimeType: 'application/pdf'
      });
  
      const fileMessage = documentMessageById({
        toInput: userNumber,
        type: 'document',
        id: fileId.id,
        filename
      });
  
      await sendWhatsMessage(phonNoId, fileMessage);
      return true;
    } catch (error) {
      console.error("Error enviando el PDF por WhatsApp:", error);
      return false;
    }
};


module.exports = {
  generateCotizacionContext,
  sendDocumentBuffer
};