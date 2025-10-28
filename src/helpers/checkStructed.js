const pool = require("../configs/db");
const axios = require("axios");
const FormData = require("form-data");

const {
  checkForUserDocument,
  updateConvoStatus,
} = require("../controllers/webhook.controller");
const { textPlainMessage } = require("../helpers/messagesFormats");
const { sendWhatsMessage } = require("../utils/whatsappEndpoints");
const {
  isAvalDocument,
  validateNotificationAttempts,
  validateDocumentExpiration,
  validateAndUpdateDocumentCount,
  setExtraccionType,
  deleteRejectedDocument,
} = require("./documentValidations");
const { setExtraccionBuffer } = require("./documentsNotifications");
const {
  DOCUMENT_STATUS,
  getDocumentRequirements,
} = require("./documentsUtils");
const {
  createUnstructuredRecord,
} = require("../controllers/unstructured.controller");
const whatsIdNum = process.env.WHATS_ID_NUMBER;
// Preguntas unificadas (índices 1..30)

// Mapeo de clasificación
const mapeoClasification = {
  ID_INE_TIPO_E: "ID",
  ID_IFE_TIPO_D: "ID",
  ID_INE_TIPO_G: "ID",
  ID_PASAPORTE: "ID",
  COMPROBANTE_CFE: "Comprobante de Domicilio",
  COMPROBANTE_TELMEX: "Comprobante de Domicilio",
  CEDULA_SAT: "Constancia de Situación Fiscal",
  EECC_BBVA_ELECTRO: "Comprobante de Ingresos",
  EECC_CITIBAN_F01: "Comprobante de Ingresos",
  EECC_SANTANDER_F03: "Comprobante de Ingresos",
  EECC_BANORTEF_FE: "Comprobante de Ingresos",
  EECC_NU: "Comprobante de Ingresos",
  EECC_HSBC_FE: "Comprobante de Ingresos",
  EECC_BANBAJIO: "Comprobante de Ingresos",
  EECC_SCOTIABANK_FE: "Comprobante de Ingresos",
  EECC_BANCOAZTECA_FE: "Comprobante de Ingresos",
  OTROS: "Documento no clasificado",
};

const validateDocument = async () => {
  // console.log("Validando documentos...");
  try {
    // 1) Obtener los "estatus=1" => El extractor estructurado finalizó
    const [rows] = await pool.query(
      "SELECT id, document_id, resultado, convo FROM Extraccion WHERE estatus = 1"
    );

    if (rows.length === 0) {
      console.log("No hay documentos para validar (estatus=1).");
      return;
    }
    // 2) Filtrarlos con "CLASIFICACION" vacía
    const emptyDocs = [];
    // rows.filter((row) => {
    //   try {
    //     const jsonString = row.resultado.replace(/'/g, '"');
    //     const data = JSON.parse(jsonString);
    //     return data.CLASIFICACION === "" || !data.CLASIFICACION;
    //   } catch (err) {
    //     // Error parseando => descartar
    //     return false;
    //   }
    // });
    // console.log("Documentos con CLASIFICACION vacía:", emptyDocs);

    //Documentos no estructurados
    if (emptyDocs.length !== 0) {
      // 3) Para cada doc vacío, llamar al no estructurado
      for (const element of emptyDocs) {
        const recordId = element.id;
        const docId = element.document_id;
        const userPhone = element.convo;
        //1) Actualizamos el documento
        await pool.query(
          `
              UPDATE Documents
              SET Type = "No estructurado", Status = ?
              WHERE ID = ?
            `,
          [DOCUMENT_STATUS.ANALIZANDO, docId]
        );
        console.log(
          `Documento con ID=${docId} y recordId=${recordId} => CLASIFICACION "No estructurado"`
        );

        // 3a) Obtener el documento binario
        const [docRow] = await pool.query(
          "SELECT Document, MimeType, DocumentName FROM Documents WHERE ID = ?",
          [docId]
        );
        if (!docRow || docRow.length === 0) {
          console.log(`No se encontró archivo (Documents) para ID=${docId}`);
          continue;
        }
        const mimeType = docRow[0].MimeType || "application/pdf";
        const fileName = docRow[0].DocumentName;
        const docBuffer = docRow[0].Document;

        const id_documento = docId;
        const id_expediente = userPhone;
        const { data } = await createUnstructuredRecord({
          convo: id_expediente,
          document_id: id_documento,
        });

        // 3b) Preparar form-data para NO estructurado
        const formDataUnstructured = new FormData();

        // Importar módulos necesarios para manejo de archivos
        const fs = require("fs");
        const path = require("path");

        // Crear directorio 'files' si no existe
        const filesDir = path.join(__dirname, "../../files");
        if (!fs.existsSync(filesDir)) {
          fs.mkdirSync(filesDir, { recursive: true });
        }

        // Usar el directorio 'files' dentro del proyecto
        const tempFilePath = path.join(filesDir, fileName || "documento_temp");

        // Guardar temporalmente el buffer en un archivo
        fs.writeFileSync(tempFilePath, docBuffer);

        // console.log("Archivo temporal creado en:", tempFilePath);

        // Crear el FormData según el formato requerido
        formDataUnstructured.append("documento_id", data.id);
        formDataUnstructured.append("expediente_id", id_expediente || "0");
        // formDataUnstructured.append("documento", tempFilePath, {
        //   filename: fileName,
        //   contentType: mimeType,
        // });
        formDataUnstructured.append("documento", fs.createReadStream(tempFilePath));
        formDataUnstructured.append(
          "webhook_url",
          process.env.URL_BASE + "/unstructured/" + data.id
        );
        formDataUnstructured.append("tipo_documento", "0");


        // Asegurarse de que la URL incluya el endpoint completo
        const apiUrl = `${process.env.UNSTRUCTURED_BASE}`;
        console.log("Llamando al endpoint no estructurado...", apiUrl);

        const headers = formDataUnstructured.getHeaders();
        let uploadResponseStructured = null;
        try {
          uploadResponseStructured = await axios({
            method: "post",
            url: apiUrl,
            data: formDataUnstructured,
            headers,
            maxBodyLength: Infinity, 
            maxContentLength: Infinity,
          });
          const unstructuredResult = uploadResponseStructured.data;
          
        } catch (error) {
          console.log({error});
          console.error(
            "Error al llamar al extractor no estructurado:",
            error.message
          );
          if (error.response) {
            console.error("Respuesta de error:", error.response.data);
          } else {
            console.error("Error completo:", error);
          }
        } finally {
          // Limpiar el archivo temporal
          try {
            fs.unlinkSync(tempFilePath);
            console.log("Archivo temporal eliminado:", tempFilePath);
          } catch (err) {
            console.error("Error al eliminar archivo temporal:", err);
          }
        }

        await pool.query(`DELETE FROM Extraccion WHERE id=?`, [recordId]);
      }
      console.log("Documentos con CLASIFICACION vacía procesados:", emptyDocs);
    }

    const [rowsDocType] = await pool.query(
      // 'SELECT id, resultado, document_id, convo FROM Extraccion WHERE doc_type = "Desconocido" AND estatus = 1'
      'SELECT id, resultado, document_id, convo FROM Extraccion WHERE doc_type = "Desconocido" AND estatus = 1 AND NOT EXISTS (SELECT 1 FROM Extraccion e WHERE e.convo = Extraccion.convo AND e.estatus != 1)'
    );

    //Documentos estructurados
    if (rowsDocType.length !== 0) {
      for (const row of rowsDocType) {
        const data = JSON.parse(row.resultado.replace(/'/g, '"'));
        const clasificacion = data.CLASIFICACION;
        const mappedDocType = mapeoClasification[clasificacion];
        const [rowsUser] = await pool.query(
          "SELECT RFC FROM Buro WHERE Convo = ?",
          [row.convo]
        );

        console.log(`Registro ${row.id} con CLASIFICACION="${clasificacion}".`);
        // 3) Verificas si clasificacion está en tu diccionario
        if (mappedDocType) {
          // Validación de vigencia del documento: {isValid, message}
          const validationResult = validateDocumentExpiration(
            mappedDocType,
            data
          );
          if (!validationResult.isValid) {
            let whatsMessage = validationResult.message;
            let acceptedDoc = false;
            const [rechazado] = await pool.query(
              `SELECT * FROM Documents WHERE Convo = ? AND Type = ? AND Status = ?`,
              [row.convo, mappedDocType, DOCUMENT_STATUS.RECHAZADO]
            );
            if (rechazado.length > 0) {
              acceptedDoc = true;
              await pool.query(`DELETE FROM Documents WHERE ID = ?`, [
                rechazado[0].ID,
              ]);
              await pool.query("DELETE FROM Extraccion WHERE document_id = ?", [
                rechazado[0].ID,
              ]);
            }
            await pool.query(
              `
                UPDATE Documents
                SET Type = ?, Status = ?, Comment = ?, Accepted = ?
                WHERE ID = ?
              `,
              [
                mappedDocType,
                DOCUMENT_STATUS.RECHAZADO,
                whatsMessage,
                acceptedDoc,
                row.document_id,
              ]
            );
            await pool.query(
              `
                UPDATE Extraccion
                SET doc_type = ?
                WHERE id = ?
              `,
              [mappedDocType, row.id]
            );

            // await sendWhatsMessage(
            //   whatsIdNum,
            //   textPlainMessage({
            //     toInput: row.convo,
            //     message: whatsMessage,
            //   })
            // );

            console.log(
              `Documento ${mappedDocType} rechazado por vigencia inválida.`
            );
            setExtraccionBuffer(row.convo, mappedDocType, whatsIdNum);
            if (mappedDocType !== "Comprobante de Ingresos") {
              continue;
            }
          }

          // Actualizar el tipo de documento en Extraccion
          await setExtraccionType(mappedDocType, row.id);
          console.log(`Extraccion[${row.id}] => doc_type="${mappedDocType}".`);

          // También actualizar la tabla Documents
          const docID = row.document_id;
          if (docID) {
            //Borrar el documento y la extraccion rechazados con el mismo tipo
            // await deleteRejectedDocument(mappedDocType, row.convo);

            if (["Comprobante de Ingresos"].includes(mappedDocType)) {
              const isAval =
                rowsUser[0]?.RFC && isAvalDocument(rowsUser[0]?.RFC, data);
              if (isAval) {
                await setExtraccionType("Comprobante de Ingresos aval", row.id);
              }
              await validateAndUpdateDocumentCount({
                convo: row.convo,
                documentType: isAval
                  ? "Comprobante de Ingresos aval"
                  : mappedDocType,
                documentId: row.document_id,
                whatsIdNum,
                maxCount: 3,
                data: data,
              });
              continue;
            }

            //obtener el regimen
            const [userRegimen] = await pool.query(
              "SELECT regimen FROM Convos WHERE userPhone = ?",
              [ row.convo]
            );

            let docType = mappedDocType;

            if(userRegimen[0].regimen === "PM" && mappedDocType === "ID"){
              docType = "Identificación Rep. Legal";
            }

            await pool.query(
              `
                UPDATE Documents
                SET Type = ?, Status = ?, Accepted = ?
                WHERE ID = ?
              `,
              [docType, DOCUMENT_STATUS.ANALIZADO, true, docID]
            );
            // await sendWhatsMessage(
            //   whatsIdNum,
            //   textPlainMessage({
            //     toInput: row.convo,
            //     message: `Gracias, ya tenemos tu documento "${mappedDocType}"`,
            //   })
            // );
            setExtraccionBuffer(row.convo, docType, whatsIdNum);

            console.log(`Documents[${docID}] => Type="${mappedDocType}".`);
          }
        } else {
          console.log(
            `La CLASIFICACION="${clasificacion}" no está en el mapeo. Registro ${row.id} se mantiene con doc_type="Desconocido".`
          );
        }
      }
    }

    emptyDocs;
  } catch (error) {
    console.error("Error en validateDocument:", error);
    throw new Error("Failed to validate document.");
  }
};

const validateNotificationDocument = async () => {
  try {
    const [usersInOnboarding] = await pool.query(
      "SELECT * FROM Convos WHERE Status = ?",
      ["onboarding"]
    );

    if (usersInOnboarding.length > 0) {
      for (const user of usersInOnboarding) {
        const userRegimen = user.regimen;
        const userNumber = user.userPhone;

        let missingDocs = [];
        for (const doc of getDocumentRequirements(userRegimen).requiredDocs) {
          let hasDoc = false;
          if (
            [
              "Comprobante de Ingresos",
              "Comprobante de Ingresos aval",
            ].includes(doc)
          ) {
            hasDoc = await checkForUserDocument(userNumber, doc, 3);
          } else {
            hasDoc = await checkForUserDocument(userNumber, doc);
          }
          if (!hasDoc) {
            missingDocs.push(doc);
          }
        }

        if (missingDocs.length > 0) {
          const { hasAttempts, isMoreThan24Hrs } =
            await validateNotificationAttempts(userNumber);

          if (hasAttempts && isMoreThan24Hrs) {
            let checklistMessage =
              "Por favor, para continuar con el proceso envíe los siguientes documentos:\n";
            missingDocs.forEach((doc) => {
              checklistMessage += `- ${doc}: ${
                getDocumentRequirements(userRegimen).docPrompts[doc]
              }\n`;
            });
            checklistMessage +=
              "\nEnvía todos los documentos solicitados para continuar con el proceso de onboarding. ¡Gracias!";

            await sendWhatsMessage(
              whatsIdNum,
              textPlainMessage({
                toInput: userNumber,
                message: checklistMessage,
              })
            );
          } else if (!hasAttempts && isMoreThan24Hrs) {
            console.log(
              `${userNumber} no tiene mas intentos. Pasa a estado de Revision_onboarding`
            );
            await updateConvoStatus({
              userPhone: userNumber,
              newStatus: "Revision_onboarding",
            });
            await sendWhatsMessage(
              whatsIdNum,
              textPlainMessage({
                toInput: userNumber,
                message: `No hemos recibido los documentos necesarios para continuar con tu proceso. Un agente MAKO se contactará contigo para más información. \n¡Gracias!`,
              })
            );
          }
        }
      }
    }
  } catch (error) {
    console.error("Error al validar documentos:", error);
  }
};

module.exports = {
  validateDocument,
  validateNotificationDocument,
  validateDocumentExpiration,
};
