const pool = require('../configs/db');
const { setExtraccionBuffer } = require('../helpers/documentsNotifications');
const { getDocumentRequirements } = require('../helpers/documentsUtils');
const { validateNotificationAttempts } = require('../helpers/documentValidations');
const { sendWhatsMessage } = require('../utils/whatsappEndpoints');
const { checkForUserDocument } = require('./webhook.controller');

const getUnstructuredById = async (req, res) => {
  try {
    const { id } = req.params;
    const [result] = await pool.execute(
      "SELECT * FROM unstructured_extraction WHERE id = ?",
      [id]
    );
    if (result.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Record not found",
      });
    }
    return res.status(200).json({
      success: true,
      data: result[0],
    });
  } catch (error) {
    console.error("Error fetching unstructured record:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

const MAP_DOC_TYPE = {
  0: "Desconocido",
  1: "Acta Constitutiva",
  2: "Modificaciones acta constitutiva",
  3: "Representantes legales extras",
  4: "Estado financiero",
  5: "Relación patrimonial PFAE",
}

const updateUnstructuredById = async (req, res) => {
  const whatsIdNum = process.env.WHATS_ID_NUMBER;
  try {
    const { id } = req.params;
    const { tipo_documento:doc_type, extracted_data:resultado, success } = req.body;

    if (!id || !doc_type || !resultado) {
      return res.status(400).json({
        success: false,
        message: "Missing required fields",
      });
    }

    const doc_type_name = MAP_DOC_TYPE[Number(doc_type)];

    const timestamp = new Date().toISOString();
    const status = "analizado";

    const [result] = await pool.execute(
      "UPDATE unstructured_extraction SET doc_type = ?, resultado = ?, status = ?, timestamp = ? WHERE id = ?",
      [doc_type_name, success ? JSON.stringify(resultado) : null, status, timestamp, id]
    );
    
    //update document status
    const [unstructured_extraction] = await pool.execute(
      "SELECT document_id FROM unstructured_extraction WHERE id = ?",
      [id]
    );
    const document_id = unstructured_extraction[0].document_id;
    await pool.execute(
      "UPDATE Documents SET Status = ?, Type = ? ,Accepted = ? WHERE ID = ?",
      [status,doc_type_name, success, document_id]
    );
    console.log("Docuemento no estructurado actualizado exitosamente");

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Record not found",
      });
    }

    const [userNumberRes] = await pool.execute(
      "SELECT Convo FROM Documents WHERE ID = ?",
      [document_id]
    );
    const userNumber = userNumberRes[0].Convo;

    setExtraccionBuffer(userNumber,doc_type_name , whatsIdNum);

    return res.status(200).json({
      success: true,
      message: "Record updated successfully",
      data: {
        id,
        doc_type: doc_type_name,
        resultado,
        status,
        timestamp,
      },
    });
  } catch (error) {
    console.error("Error updating unstructured record:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

const createUnstructuredRecord = async ({
  convo,
  document_id,
}) => {
  try {
    const timestamp = new Date().toISOString();
    const [result] = await pool.execute(
      "INSERT INTO unstructured_extraction (Convo, document_id, doc_type, resultado, status, timestamp) VALUES (?, ?, ?, ?, ?, ?)",
      [
        convo,
        document_id,
        "Desconocido",
        JSON.stringify({}),
        "esperando",
        timestamp,
      ]
    );
    return {
      success: true,
      message: "Record created successfully",
      data: {
        id: result.insertId,
        convo,
        document_id,
        doc_type: "Desconocido",
        resultado: JSON.stringify({}),
        status: "esperando",
        timestamp,
      },
    };
  } catch (error) {
    console.error("Error creating unstructured record:", error);
    return {
      success: false,
      message: "Internal server error",
    };
  }
};

module.exports = {
  getUnstructuredById,
  updateUnstructuredById,
  createUnstructuredRecord,
};
