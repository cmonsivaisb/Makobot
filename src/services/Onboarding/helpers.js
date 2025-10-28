const { checkForUserDocument } = require('../../controllers/webhook.controller');
async function checkUserDocuments(
  userNumber,
  userMessage,
  usageText,
  userRegimen = "PFAE",
) {//Soon to be deprecated, checks document by document if all are met.
  if (userRegimen === "PM") {
    checkFlags = {
      checkID: false,
      checkProofOfAddress: true,
      checkProofOfTaxes: true,
      checkProofOfIncome: false,
      checkDeclaracion: false,
      checkRelacion: false,
      checkProofOfIncomeAval: false,
      checkActaConstitutiva: true,
      checkPoderNotarial: true,
      checkRepLegalID: true,
      checkModificaciones: true, // Optional
      checkInfoFinanciera: true, // Optional
      checkEstados: true
    };
  } else {
    checkFlags = {
      checkID: true,
      checkProofOfAddress: true,
      checkProofOfTaxes: true,
      checkProofOfIncome: true,
      checkDeclaracion: true,
      checkRelacion: true, // Optional
      checkProofOfIncomeAval: true,
      checkActaConstitutiva: false,
      checkPoderNotarial: false,
      checkRepLegalID: false,
      checkModificaciones: false,
      checkInfoFinanciera: false,
      checkEstados: false
    };
  }

  const requiredDocuments = [

    // ===== Persona Física =====
    {
      name: "Identificación Oficial con fotografía y firma",
      check: checkFlags.checkID,
      checkFunction: async () => await checkForUserDocument(userNumber, "ID"),
      prompt: " vigente."
    },
    {
      name: "Comprobante de Domicilio",
      check: checkFlags.checkProofOfAddress,
      checkFunction: async () => await checkForUserDocument(userNumber, "Comprobante de Domicilio"),
      prompt: " no mayor a 3 meses."
    },
    {
      name: "Constancia de Situación Fiscal",
      check: checkFlags.checkProofOfTaxes,
      checkFunction: async () => await checkForUserDocument(userNumber, "Constancia de Situación Fiscal"),
      prompt: " no mayor a 6 meses."
    },
    {
      name: "Comprobante de Ingresos",
      check: checkFlags.checkProofOfIncome,
      checkFunction: async () => await checkForUserDocument(userNumber, "Comprobante de Ingresos", 3),
      prompt: " de sus 3 últimos estados de cuenta bancarios."
    },
    // {
    //   name: "Declaración Anual de Impuestos",
    //   check: checkFlags.checkDeclaracion,
    //   checkFunction: async () => await checkForUserDocument(userNumber, "Declaración Anual de Impuestos"),
    //   prompt: ", necesitamos las Declaraciones Anuales de Impuestos (últimos 2 años)."
    // },
    {
      name: "Comprobante de Ingresos aval",
      check: checkFlags.checkProofOfIncomeAval,
      checkFunction: async () => await checkForUserDocument(userNumber, "Comprobante de Ingresos aval", 3),
      prompt: " de los 3 últimos estados de cuenta bancarios."
    },
    // {
    //   name: "Relación Patrimonial",
    //   check: checkFlags.checkRelacion,
    //   checkFunction: async () => await checkForUserDocument(userNumber, "Relación Patrimonial"),
    //   prompt: ", necesitamos una Relación Patrimonial (activos con los que cuentes)."
    // },

    // ===== Persona Moral =====
    {
      name: "Acta Constitutiva",
      check: checkFlags.checkActaConstitutiva,
      checkFunction: async () => await checkForUserDocument(userNumber, "Acta Constitutiva"),
      prompt: ", necesitamos el Acta Constitutiva de tu empresa (copia legible)."
    },
    {
      name: "Poder Notarial",
      check: checkFlags.checkPoderNotarial,
      checkFunction: async () => await checkForUserDocument(userNumber, "Poder Notarial"),
      prompt: ", necesitamos el Poder Notarial del representante legal."
    },
    {
      name: "Identificación Rep. Legal",
      check: checkFlags.checkRepLegalID,
      checkFunction: async () => await checkForUserDocument(userNumber, "Identificación Rep. Legal"),
      prompt: ", necesitamos la identificación oficial vigente del representante legal y del accionista."
    },
    {
      name: "Modificaciones accionarias",
      check: checkFlags.checkModificaciones,
      checkFunction: async () => await checkForUserDocument(userNumber, "Modificaciones accionarias"),
      prompt: ", necesitamos las modificaciones accionarias (si es que existen), ¿Cuentas con este documento?."
    },
    {
      name: "Información Financiera",
      check: checkFlags.checkInfoFinanciera,
      checkFunction: async () => await checkForUserDocument(userNumber, "Información Financiera"),
      prompt: ", necesitamos la información financiera de avales."
    },
    {
      name: "Estados Financieros",
      check: checkFlags.checkEstados,
      checkFunction: async () => await checkForUserDocument(userNumber, "Estados Financieros"),
      prompt: ", necesitamos los estados financieros de los últimos 2 años (calendario y parcial)."
    }
  ];

  const missingDocs = [];
  for (const doc of requiredDocuments) {
    if (doc.check) {
      const hasDocument = await doc.checkFunction();
      if (!hasDocument) {
        missingDocs.push(doc);
      }
    }
  }

  if (missingDocs.length > 0) {
    // Construir un mensaje que liste todos los documentos faltantes
    let checklistMessage = "Para continuar con el proceso necesitamos que nos envíe los siguientes documentos:\n\n";
    missingDocs.forEach(doc => {
      checklistMessage += `- ${doc.name} ${doc.prompt}\n`;
    });
    checklistMessage += "\nUna vez nos envíe los documentos tomaremos unos minutos para analizarlos y hacer las validaciones necesarias.";
    // return await getSaptivaAIResponse(combinedPrompt, userMessage, userNumber);
    return checklistMessage;
  }

  return false;
}

module.exports = {
  checkUserDocuments,
}