/**
 * Funciones de validación para documentos
 */
const { parse, isValid:isDateValid,differenceInMonths } = require('date-fns')
const { es } = require('date-fns/locale')

const pool = require("../configs/db");
const { updateConvoStatus } = require("../controllers/webhook.controller");
const { textPlainMessage } = require("../helpers/messagesFormats");
const { sendWhatsMessage } = require("../utils/whatsappEndpoints");
const { setExtraccionBuffer } = require('./documentsNotifications');
const { RFC_FIELDS, DOCUMENT_STATUS, possibleFormats } = require("./documentsUtils");

/**
 * Obtiene el RFC de un documento revisando múltiples campos posibles
 * @param {Object} data - Datos del documento
 * @returns {string} RFC encontrado o cadena vacía
 */
function getDocumentRFC(data) {
  for (const field of RFC_FIELDS) {
    if (data[field] && data[field].trim() !== "") {
      return data[field];
    }
  }
  return "";
}

/**
 * Valida si el RFC del documento coincide con el RFC del usuario
 * @param {string} userRFC - RFC del usuario
 * @param {Object} documentData - Datos del documento
 * @returns {boolean} true si los RFCs son diferentes y el documento tiene RFC
 */
function isAvalDocument(userRFC, documentData) {
  const documentRFC = getDocumentRFC(documentData);
  console.log({documentRFC, userRFC})
  console.log(documentRFC !== "" && userRFC !== documentRFC)
  return userRFC !== documentRFC;
}

/**
 * Cambia el estado de un documento
 * @param {number} documentId - ID del documento
 * @param {string} newStatus - Nuevo estado del documento
 * @returns {Object} Documento actualizado
 * @throws {Error} Si el estado no es válido o el documento no existe
 */
async function changeDocumentStatus(documentId, newStatus) {
  try {
    if (!Object.values(DOCUMENT_STATUS).includes(newStatus)) {
      throw new Error("Estado no válido");
    }
    const result = await pool.query(
      `
            UPDATE Documents
            SET Status = ?
            WHERE ID = ?
        `,
      [newStatus, documentId]
    );

    if (result.rowCount === 0) {
      throw new Error("Documento no encontrado");
    }

    return result;
  } catch (error) {
    throw error;
  }
}

/**
 * Valida los intentos de notificación
 * @param {number} convo - ID de la conversación
 * @returns {Promise<boolean>} true si se puede notificar, false si no
 * @throws {Error} Si la conversación no existe
 */
async function validateNotificationAttempts(convo) {
  try {
    const [result] = await pool.query(
      `
            SELECT * FROM Notifications
            WHERE Convo = ?
        `,
      [convo]
    );

    const userNotification = result[0] || null;
    if (!userNotification) {
      //crea una nueva notificación con 0 intentos y fecha actual
      await pool.query(
        `
                INSERT INTO Notifications (Convo, Attempts, last_attempt_at)
                VALUES (?, ?, ?);
            `,
        [convo, 0, new Date()]
      );
      return { hasAttempts: true, isMoreThan24Hrs: true };
    } else if (userNotification.Attempts >= 3) {
      return { hasAttempts: false, isMoreThan24Hrs: true };
    } else {
      //valida si el último intento fue hace más de 24 horas
      const lastAttempt = new Date(userNotification.last_attempt_at);
      const now = new Date();
      const diff = now - lastAttempt;
      if (diff < 24 * 60 * 60 * 1000) {
        return { hasAttempts: true, isMoreThan24Hrs: false };
      }
      await pool.query(
        `
                UPDATE Notifications
                SET Attempts = ?, last_attempt_at = ?
                WHERE Convo = ?
            `,
        [Number(userNotification.Attempts) + 1, new Date(), convo]
      );
    }

    return { hasAttempts: true, isMoreThan24Hrs: true };
  } catch (error) {
    throw error;
  }
}

/**
 * Reinicia el número de intentos y actualiza la fecha de último intento
 * @param {string} convo - ID de la conversación
 * @returns {Promise<void>}
 * @throws {Error} Si hay un error al actualizar la conversación
 */
async function resetAttempts(convo) {
  try {
    //obtener la conversación
    const [result] = await pool.query(
      `
            SELECT * FROM Notifications
            WHERE Convo = ?
        `,
      [convo]
    );
    const userNotification = result[0] || null;
    if (!userNotification) {
      //crea una nueva notificación con 0 intentos y fecha actual
      await pool.query(
        `
                INSERT INTO Notifications (Convo, Attempts, last_attempt_at)
                VALUES (?, ?, ?);
            `,
        [convo, 0, new Date()]
      );
      return;
    }
    await pool.query(
      `
            UPDATE Notifications
            SET Attempts = 0, last_attempt_at = ?
            WHERE Convo = ?
        `,
      [new Date(), convo]
    );
  } catch (error) {
    throw error;
  }
}

/**
 * Valida la vigencia de un documento según su tipo
 * @param {string} documentType - Tipo de documento a validar
 * @param {Object} data - Datos extraídos del documento
 * @returns {Object} Objeto con el resultado de la validación
 */
function validateDocumentExpiration(documentType, data) {
  switch (documentType) {
    case "Comprobante de Domicilio":
      return {
        isValid: data.COMP_Q08_VIGENCIA_3MESES === "SI",
        message:
          "El comprobante de domicilio debe tener una vigencia menor a 3 meses. Por favor, envía un comprobante más reciente.",
      };

    case "Constancia de Situación Fiscal":
      return {
        isValid: data.ING_Q08_VIGENCIA_6MESES === "SI",
        message:
          "La constancia de situación fiscal debe tener una vigencia menor a 6 meses. Por favor, envía una constancia más reciente.",
      };

    case "ID":
      if (data?.VIGENCIA) {
        const currentYear = new Date().getFullYear();
        const vigYear = Number(data.VIGENCIA);
        return {
          isValid: vigYear >= currentYear,
          message: vigYear >= currentYear
            ? ""
            : "La INE no se encuentra vigente. Por favor envía una más reciente."
        };
      }

      // Validación de Pasaporte (campo PS_FVENCIMIENTO en formato 'dd.MM.yyyy')
      if (data?.PS_FVENCIMIENTO) {
        const parsedPassport = parse(
          data.PS_FVENCIMIENTO,
          'dd.MM.yyyy',
          new Date()
        );
        if (!isDateValid(parsedPassport)) {
          return {
            isValid: false,
            message: "No se pudo leer la fecha de expiración del pasaporte."
          };
        }
        const now = new Date();
        return {
          isValid: parsedPassport >= now,
          message: parsedPassport >= now
            ? ""
            : "El pasaporte está vencido. Por favor envía uno vigente."
        };
      }

      return {
        isValid: false,
        message: "No encontré la vigencia ni de INE ni de pasaporte. Asegúrate de incluir uno de los dos."
      };
    case "Comprobante de Ingresos aval":
    case "Comprobante de Ingresos":
      //validar si tienen el campo: EC_PERIODO.
      console.log("EECC_PERIODO", data?.EECC_PERIODO);
      if (!data?.EECC_PERIODO ?? !data?.NU_PERIODO) {
        return {
          isValid: true,
          message: "",
        };
      }

      const periodDate = parsePeriodDate(data?.EECC_PERIODO ?? data?.NU_PERIODO);
      console.log({
        periodDate,
        isValid: isWithinValidPeriod(periodDate)
      })
      const isValid = isWithinValidPeriod(periodDate);

      return {
        isValid,
        message: isValid
          ? ""
          : "El comprobante de ingresos debe tener una vigencia menor a 4 meses. Por favor, envía un comprobante más reciente.",
        periodDate,
      };

    default:
      return {
        isValid: true,
        message: "",
      };
  }
}

const parsePeriodDate = (period) => {
  if (!period) return null;
  
  console.log('Periodo original:', period);
  
  // Normalizamos: mayúsculas y quitamos "DEL", "AL", etc.
  const normalized = period.toLowerCase()
    .replace(/del|al|desde|hasta/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  

  // Usamos expresiones regulares para capturar fechas con diferentes patrones
  const possibleDates = normalized.match(/\d{1,2}\s+(?:ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)\s+\d{4}|\d{1,2}[-/](?:\d{1,2}|\w+)[-/]\d{4}|\d{1,2}(?:[-/ ]\w{3,}|[-/]\d{2,4}| de \w+ \d{4}|\s\w{3,} \d{4})/gi)
  

  if (!possibleDates || possibleDates.length === 0) return null

  let lastDate = possibleDates[possibleDates.length - 1].trim()
  
  
  // Intentamos parsear con diferentes formatos
  for (let format of possibleFormats) {
    try {
      const parsedDate = parse(lastDate, format, new Date(), { locale: es })
      if (isDateValid(parsedDate)) {
        return parsedDate
      }
    } catch (e) {
      console.log('Error con formato', format, e.message);
      continue
    }
  }

  return null
}


function isWithinValidPeriod(date) {
  const documentDate = new Date(date);
  const now = new Date();
  
  // Calculate difference considering only month and year
  const monthDiff = (now.getFullYear() - documentDate.getFullYear()) * 12 + 
    (now.getMonth() - documentDate.getMonth());
  
  console.log({
    documentDate,
    now,
    monthDiff
  });
  
  return monthDiff <= 4;
}

function numberToText(number) {
  const numbers = {
    1: "Primer", 2: "Segundo", 3: "Tercer", 4: "Cuarto", 5: "Quinto", 6: "Sexto"
  };
  return numbers[number];
}

/**
 * Valida y actualiza el conteo de documentos de un tipo específico
 * @param {Object} params - Parámetros de la función
 * @param {string} params.convo - ID de la conversación
 * @param {string} params.documentType - Tipo de documento
 * @param {number} params.documentId - ID del documento
 * @param {number} params.whatsIdNum - ID de WhatsApp para enviar mensajes
 * @param {number} params.maxCount - Número máximo de documentos permitidos
 * @returns {Promise<boolean>} true si se alcanzó el límite máximo, false si no
 */
async function validateAndUpdateDocumentCount({
  convo,
  documentType,
  documentId,
  whatsIdNum,
  maxCount = 3,
  data
}) {
  let status = DOCUMENT_STATUS.ANALIZADO;
  const [rows] = await pool.execute(
    `
    SELECT Documents.ID, Documents.Convo, Documents.Type, Extraccion.*
    FROM Documents
    LEFT JOIN Extraccion ON Extraccion.document_id = Documents.ID
    WHERE Documents.Convo = ? AND Documents.Status = ? AND Documents.Type REGEXP ?
    `,
    [convo, DOCUMENT_STATUS.ANALIZADO, `^${documentType}( [0-9]+)?$`]
  );

  if (rows.length >= maxCount) {
    await sendWhatsMessage(
      whatsIdNum,
      textPlainMessage({
        toInput: convo,
        message: `Gracias, ya tenemos todos los ${documentType}`,
      })
    );
    return;
  }
  const prevResultado = rows.length > 0 ? rows[0]?.resultado.replace(/'/g, '"') : null;
  const prevData = prevResultado ? JSON.parse(prevResultado) : null;
  
  let whatsMessage = "";
  if (["Comprobante de Ingresos", "Comprobante de Ingresos aval"].includes(documentType)) {
    const prevRFC = prevData ? getDocumentRFC(prevData) : null;
    const currentRFC = getDocumentRFC(data);
    //validar que el banco sea el mismo
    const prevBank = prevData?.CLASIFICACION;
    if (prevBank && prevBank !== data?.CLASIFICACION) {
      whatsMessage = `El ${documentType} no corresponde al banco previamente envíado.`;
      console.log(whatsMessage);
      status = DOCUMENT_STATUS.RECHAZADO;

    }else if (prevRFC && prevRFC !== currentRFC) { //validar que rfc sea el mismo
      whatsMessage = `El ${documentType} no corresponde al RFC previamente envíado.`;
      console.log(whatsMessage);
      status = DOCUMENT_STATUS.RECHAZADO;

    }else if (rows.length > 0) {//validar que sean meses consecutivos
      const currentPeriod = parsePeriodDate(
        data?.EECC_PERIODO && data?.EECC_PERIODO.trim() !== "" 
          ? data?.EECC_PERIODO 
          : data?.NU_PERIODO
      );
      let monthsDiff = [];
      for (let i = 0; i < rows.length; i++) {
        const jsonString = rows[i].resultado.replace(/'/g, '"');
        const rowData = JSON.parse(jsonString);
        const rowPeriod = rowData["EECC_PERIODO"] && rowData["EECC_PERIODO"].trim() !== "" 
        ? rowData["EECC_PERIODO"] 
        : rowData["NU_PERIODO"];
        const rowPeriodDate = parsePeriodDate(rowPeriod);
        console.log({ rowPeriodDate });
        const monthDiff = Math.abs((currentPeriod?.getFullYear() - parsePeriodDate(rowPeriod)?.getFullYear()) * 12 + 
          (currentPeriod?.getMonth() - parsePeriodDate(rowPeriod)?.getMonth()));
        monthsDiff.push(monthDiff);
      }

      if (monthsDiff.some(diff => diff !== 1 && diff !== 2)) {
        whatsMessage = `Los ${documentType} no son consecutivos.`;
        console.log(whatsMessage);
        status = DOCUMENT_STATUS.RECHAZADO;
      }
    }
    
    // Ordenamiento por periodo 
    const period = data?.EECC_PERIODO ?? data?.NU_PERIODO;
    let missingNumbers = [];
    for (let i = 1; i <= maxCount; i++) {
      if (!rows.some(doc => doc.Type === `${documentType} ${i}`)) {
        missingNumbers.push(i);
      }
    }
    let docNumber = null;
    if (!period) {
      if (missingNumbers.length === 0) {
        await sendWhatsMessage(
          whatsIdNum,
          textPlainMessage({
            toInput: convo,
            message: `Lo siento, ya contamos con todos los ${documentType} necesarios.`,
          })
        );
        console.log(`Lo siento, ya contamos con todos los ${documentType} necesarios.`);
        return true;
      }
      docNumber = missingNumbers[0];
    }else {
    const periodDate = parsePeriodDate(period);
    const now = new Date();
    const monthDiff = Math.abs((now.getFullYear() - periodDate.getFullYear()) * 12 + 
    (now.getMonth() - periodDate.getMonth()));

    docNumber = monthDiff >= maxCount ? 1 : monthDiff <= 1 ? 3 : 2;
    docNumber = missingNumbers.includes(docNumber) ? docNumber : missingNumbers[0];

    const existingDoc = rows.find(doc => doc.Type === `${documentType} ${docNumber}`);
    if (existingDoc && status === DOCUMENT_STATUS.ANALIZADO) {
      whatsMessage = `Ya contamos con un ${documentType} de este periodo.`;
      console.log(whatsMessage);
      status = DOCUMENT_STATUS.RECHAZADO;
    }
  }

    //Borrar el documento y la extraccion rechazados con el mismo tipo
    const [rechazado] = await pool.query(
      `SELECT * FROM Documents WHERE Convo = ? AND Type = ? AND Status = ?`,
      [convo, `${documentType} ${docNumber}`, DOCUMENT_STATUS.RECHAZADO]
    );
    let accepted = whatsMessage.length === 0;
    if (rechazado.length > 0) {
      await deleteRejectedDocument(`${documentType} ${docNumber}`, convo);
      accepted = true;
    }
    await pool.query(
      `
      UPDATE Documents
      SET Type = ?, Status = ?, Accepted = ?, Comment = ?

      WHERE ID = ?
      `,
      [`${documentType} ${docNumber}`, status, accepted, whatsMessage, documentId]
    );
    
    console.log(
      `Documents[${documentId}] actualizado => Type="${documentType} ${docNumber}"`
    );

    setExtraccionBuffer(convo, `${numberToText(rows.length + 1)} ${documentType}`, whatsIdNum);
  }

  // await sendWhatsMessage(
  //   whatsIdNum,
  //   textPlainMessage({
  //     toInput: convo,
  //     message: `Gracias, ya tenemos tu ${numberToText(rows.length + 1)} documento de ${documentType}`,
  //   })
  // );
  return false;
}

/**
 * Actualiza el tipo de documento en la tabla Extraccion
 * @param {string} docType - Tipo de documento
 * @param {number} id - ID del documento
 * @returns {Promise<void>} 
 * @throws {Error} Si hay un error en la actualización
 */
async function setExtraccionType(docType, id) {
  try {
    await pool.query(
      `
      UPDATE Extraccion
      SET doc_type = ?
      WHERE id = ?
    `,
      [docType, id]
    );
  } catch (error) {
    throw new Error(`Error al actualizar el tipo de documento: ${error.message}`);
  }
}

/**
 * Borrar el documento y la extraccion rechazados con el mismo tipo
 * @param {string} docType - Tipo de documento
 * @param {number} convo - ID del documento
 * @returns {Promise<void>} 
 * @throws {Error} Si hay un error en la actualización
 */
async function deleteRejectedDocument(docType, convo) {
  try {
    await pool.query(
      `
      DELETE FROM Documents
      WHERE Type = ? AND Status = ?
      AND Convo = ?
    `,
      [docType, DOCUMENT_STATUS.RECHAZADO, convo]
    );
  } catch (error) {
    throw new Error(`Error al borrar el documento rechazado: ${error.message}`);
  }
}

module.exports = {
  getDocumentRFC,
  isAvalDocument,
  validateAndUpdateDocumentCount,
  changeDocumentStatus,
  validateNotificationAttempts,
  resetAttempts,
  validateDocumentExpiration,
  numberToText,
  setExtraccionType,
  deleteRejectedDocument,
};

