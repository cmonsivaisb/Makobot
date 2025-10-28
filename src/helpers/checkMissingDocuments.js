const pool = require("../configs/db");
const { getDocumentRequirements } = require("./documentsUtils");
const { sendWhatsMessage } = require('../utils/whatsappEndpoints');
const { textPlainMessage } = require('./messagesFormats');
const { updateConvoStatus } = require('../controllers/webhook.controller');
const { closeOnboardingStatus } = require('../controllers/onb.controller');

const phonNoId = process.env.WHATS_ID_NUMBER || "";

const validateMissingDocuments = async (userPhone) => {
  try {
    const [rows] = await pool.query(
      "SELECT regimen FROM Convos WHERE Status = ? AND userPhone = ?",
      ["onboarding", userPhone]
    );

    if (rows.length === 0) {
      console.log(`Usuario no encontrado: ${userPhone}.`);
      return [];
    }

    const [userDocuments] = await pool.query(
      `SELECT Type FROM Documents 
       WHERE Convo = ? AND (
         (Status = 'Analizado' AND Accepted = ?) OR
         (Status = 'Rechazado')
       )`,
      [userPhone, true]
    );

    console.log("userDocuments en validataMissingDocuments:", userDocuments);
    if (userDocuments.length === 0) {
      console.log(`No se encontraron documentos para el usuario: ${userPhone}.`);
      return [];
    }

    const userRegimen = rows[0].regimen;
    const { requiredDocs } = getDocumentRequirements(userRegimen);
    const existingDocs = userDocuments.map((doc) => doc.Type);

    // Comparar los documentos requeridos con los existentes
    const missingDocs = requiredDocs.filter((doc) => !existingDocs.includes(doc));

    if (missingDocs.length === 0) {
      await sendWhatsMessage(
        phonNoId,
        textPlainMessage({
          toInput: userPhone,
          message: `Ya se tienen tus documentos en base de datos. Un agente de MAKO se comunicará contigo para validar la información y presentarte un contrato.`
        })
      );

      await sendWhatsMessage(
        phonNoId,
        textPlainMessage({
          toInput: userPhone,
          message: `Si tienes alguna otra pregunta o necesitas más información sobre nuestros servicios de leasing en el futuro, no dudes en contactarme. ¡Que tengas un excelente día!`
        })
      );

      await updateConvoStatus({ userPhone: userPhone, newStatus: "Nuevo Chat" });
      await closeOnboardingStatus(userPhone);
    }

    // Agrupar y consolidar documentos con patrones 1-2-3
    const consolidatedDocs = [];
    const comprobantesIngresos = missingDocs.filter((doc) =>
      doc.startsWith("Comprobante de Ingresos") && !doc.includes("aval")
    );
    const comprobantesAval = missingDocs.filter((doc) =>
      doc.startsWith("Comprobante de Ingresos aval")
    );

    // Consolidar comprobantes de ingresos
    if (comprobantesIngresos.length > 0) {
      const count = comprobantesIngresos.length;
      consolidatedDocs.push(
        `${count === 1 ? "Un" : count === 2 ? "Dos" : "Tres"} ${count === 1 ? "comprobante" : count !== 1 ? "comprobantes" : "comprobantes"} de ingresos`
      );
    }

    // Consolidar comprobantes de ingresos del aval
    if (comprobantesAval.length > 0) {
      const count = comprobantesAval.length;
      consolidatedDocs.push(
        `${count === 1 ? "Un" : count === 2 ? "Dos" : "Tres"} ${count === 1 ? "comprobante" : count !== 1 ? "comprobantes" : "comprobantes"} de ingresos del aval`
      );
    }

    // Agregar otros documentos que no sean parte de los patrones 1-2-3
    const otherDocs = missingDocs.filter(
      (doc) =>
        !doc.startsWith("Comprobante de Ingresos") &&
        !doc.startsWith("Comprobante de Ingresos aval")
    );
    consolidatedDocs.push(...otherDocs);

    console.log("consolidatedDocs:", consolidatedDocs);
    return consolidatedDocs;

  } catch (error) {
    console.error("Error al validar documentos:", error);
    throw error;
  }
};

module.exports = {
  validateMissingDocuments
};