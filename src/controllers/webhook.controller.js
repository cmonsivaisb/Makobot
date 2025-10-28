const pool = require('../configs/db');

const findOrCreateConvo = async ({ userPhone, userName = null, status = null }) => {
  try {
    // Normaliza los parámetros para evitar undefined
    const safeUserPhone = userPhone ?? null;
    const safeUserName = userName ?? null;
    const safeStatus = status ?? 'Nuevo Chat';
    // First, try to find an existing conversation
    const [existingConvo] = await pool.execute(
      `
      SELECT Status
      FROM Convos
      WHERE userPhone = ?
      `,
      [safeUserPhone]
    );

    // If a conversation is found, return its status
    if (existingConvo.length > 0) {
      return {
        success: true,
        message: 'Conversation found',
        convo: {
          status: existingConvo[0].Status,
        },
      };
    }

    // If no conversation exists, create a new one
    const [newConvo] = await pool.execute(
      `
      INSERT INTO Convos (userPhone, Status, userName)
      VALUES (?, ?, ?)
      `,
      [safeUserPhone, safeStatus, safeUserName]
    );

    // Return the newly created conversation's details
    return {
      success: true,
      message: 'New conversation created',
      convo: {
        id: newConvo.insertId,
        status: safeStatus,
      },
    };
  } catch (error) {
    console.error('Error in findOrCreateConvo:', error);
    return { success: false, error };
  }
};

const updateConvoStatus = async ({ userPhone, newStatus }) => {
  try {
    const [result] = await pool.execute(
      `
      UPDATE Convos
      SET Status = ?
      WHERE userPhone = ?
      `,
      [newStatus, userPhone]
    );

    // Check if any row was updated
    if (result.affectedRows === 0) {
      return {
        success: false,
        message: 'No conversation found for the given phone number',
      };
    }

    return {
      success: true,
      message: 'Status updated successfully',
    };
  } catch (error) {
    console.error("Error updating status:", error);
    return { success: false, error };
  }
};

const updateConvoUserName = async ({ userPhone, newUserName }) => {
  try {
    const [result] = await pool.execute(
      `
      UPDATE Convos
      SET userName = ?
      WHERE userPhone = ?
      `,
      [newUserName, userPhone]
    );

    // Check if any row was updated
    if (result.affectedRows === 0) {
      return {
        success: false,
        message: 'No conversation found for the given phone number',
      };
    }

    return {
      success: true,
      message: 'User name updated successfully',
    };
  } catch (error) {
    console.error("Error updating user name:", error);
    return { success: false, error };
  }
};

const checkForUserDocument = async (userPhone, doctype, minLength=0) => {
  try {
    if (minLength !== 0) {
      //consulta todoas las entradas que tengan por coincidencia con el doctype. para obtener "doctype 1", "doctype 2", etc.
      const [rows] = await pool.execute(
        `
        SELECT ID
        FROM Documents
        WHERE Convo = ? AND Type REGEXP ? AND Accepted = ?
        `,
        [userPhone, `^${doctype}( [0-9]+)?$`, true]
      );

      return rows.length == minLength; // Returns true if a record exists, otherwise false
    }
    const [rows] = await pool.execute(
      `
      SELECT ID
      FROM Documents
      WHERE Convo = ? AND Type = ? AND Accepted = ?
      `,
      [userPhone, doctype, true]
    );

    return rows.length > 0; // Returns true if a record exists, otherwise false
  } catch (error) {
    console.error("Error checking for user ID:", error);
    throw new Error("Failed to check for user ID.");
  }
};

async function findOrCreateBuro(userPhone) {
  try {
    // Check if a record exists
    const [rows] = await pool.execute(
      `
      SELECT *
      FROM Buro
      WHERE Convo = ?
      `,
      [userPhone]
    );

    if (rows.length > 0) {
      // Return the existing record
      return rows[0];
    }

    // Create a new record if none exists
    await pool.execute(
      `
      INSERT INTO Buro (Convo)
      VALUES (?)
      `,
      [userPhone]
    );

    // Return the newly created record
    const [newRows] = await pool.execute(
      `
      SELECT *
      FROM Buro
      WHERE Convo = ?
      `,
      [userPhone]
    );

    return newRows[0];
  } catch (error) {
    console.error("Error finding or creating buro:", error);
    throw new Error("Failed to find or create buro.");
  }
}

async function getUserName(userPhone) {
  try {
    const [rows] = await pool.execute(
      `
      SELECT userName
      FROM Convos
      WHERE userPhone = ?
      `,
      [userPhone]
    );

    return rows.length > 0 ? rows[0].userName : null;
  } catch (error) {
    console.error("Error retrieving userName:", error);
    throw new Error("Failed to retrieve userName.");
  }
}

async function saveMessage(convoId, origin, message) {
  try {
    await pool.execute(
      `
      INSERT INTO Messages (Convo, Origin, Message)
      VALUES (?, ?, ?)
      `,
      [convoId, origin, message]
    );
  } catch (error) {
    console.error("Error saving message:", error);
    throw new Error("Failed to save message.");
  }
}

async function getRecentMessages(convoId) {
  try {
    const [rows] = await pool.execute(
      `
      SELECT Origin, Message
      FROM Messages
      WHERE Convo = ?
      ORDER BY Timestamp DESC
      LIMIT 5
      `,
      [convoId]
    );

    // Reverse the order so the conversation flows naturally (oldest to newest)
    return rows.reverse();
  } catch (error) {
    console.error("Error retrieving messages:", error);
    throw new Error("Failed to retrieve recent messages.");
  }
}

const createDictionaryEntry = async (keyword, description, context) => {
  try {
    // Validate inputs
    if (!keyword || !description || !context) {
      return {
        success: false,
        error: 'All fields are required',
        status: 400
      };
    }

    const [result] = await pool.execute(
      `
      INSERT INTO Dictionary (Keyword, Description, Context)
      VALUES (?, ?, ?)
      `,
      [keyword, description, context]
    );

    return {
      success: true,
      id: result.insertId,
      message: 'Entry created successfully',
      status: 201
    };
  } catch (error) {
    console.error('Error creating dictionary entry:', error);
    return {
      success: false,
      error: 'Failed to create dictionary entry',
      status: 500
    };
  }
};

const getDictionaryEntries = async (filter = {}) => {
  try {
    let query = 'SELECT * FROM Dictionary';
    const values = [];

    if (filter.id) {
      query += ' WHERE ID = ?';
      values.push(filter.id);
    } else if (filter.keyword) {
      query += ' WHERE Keyword = ?';
      values.push(filter.keyword);
    }

    const [rows] = await pool.execute(query, values);

    if (rows.length === 0) {
      return {
        success: false,
        message: 'No entries found',
        status: 404
      };
    }

    return {
      success: true,
      data: rows,
      status: 200
    };
  } catch (error) {
    console.error('Error fetching dictionary entries:', error);
    return {
      success: false,
      error: 'Failed to fetch dictionary entries',
      status: 500
    };
  }
};

const updateDictionaryEntry = async (id, updates) => {
  try {
    // Validate ID and update data
    if (!id) {
      return {
        success: false,
        error: 'ID is required',
        status: 400
      };
    }
    if (!updates.description && !updates.context) {
      return {
        success: false,
        error: 'At least one field (description or context) is required to update',
        status: 400
      };
    }

    const fields = [];
    const values = [];

    if (updates.description) {
      fields.push("Description = ?");
      values.push(updates.description);
    }
    if (updates.context) {
      fields.push("Context = ?");
      values.push(updates.context);
    }

    values.push(id);

    const query = `
      UPDATE Dictionary
      SET ${fields.join(", ")}
      WHERE ID = ?
    `;

    const [result] = await pool.execute(query, values);

    if (result.affectedRows > 0) {
      return {
        success: true,
        message: "Entry updated successfully",
        status: 200,
      };
    } else {
      return {
        success: false,
        message: "No matching entry found",
        status: 404,
      };
    }
  } catch (error) {
    console.error("Error updating dictionary entry:", error);
    return {
      success: false,
      error: "Failed to update dictionary entry",
      status: 500,
    };
  }
};

const deleteDictionaryEntry = async (id) => {
  try {
    if (!id) {
      return {
        success: false,
        error: "ID is required",
        status: 400,
      };
    }

    const [result] = await pool.execute(
      `
      DELETE FROM Dictionary
      WHERE ID = ?
      `,
      [id]
    );

    if (result.affectedRows > 0) {
      return {
        success: true,
        message: "Entry deleted successfully",
        status: 200,
      };
    } else {
      return {
        success: false,
        message: "No matching entry found",
        status: 404,
      };
    }
  } catch (error) {
    console.error("Error deleting dictionary entry:", error);
    return {
      success: false,
      error: "Failed to delete dictionary entry",
      status: 500,
    };
  }
};

const createLeasingRateEntry = async (
  category,
  period,
  rate,
  residual,
  insurance
) => {
  try {
    // Validate inputs
    if (!category || !period || !rate || !residual || !insurance) {
      return {
        success: false,
        error: "All fields are required",
        status: 400,
      };
    }

    const [result] = await pool.execute(
      `
      INSERT INTO LeasingRates (Category, Period, Rate, Residual, Insurance)
      VALUES (?, ?, ?, ?, ?)
      `,
      [
        category,
        parseInt(period),
        parseFloat(rate),
        parseFloat(residual),
        parseFloat(insurance),
      ]
    );

    return {
      success: true,
      id: result.insertId,
      message: "Leasing rate created successfully",
      status: 201,
    };
  } catch (error) {
    console.error("Error creating leasing rate:", error);
    return {
      success: false,
      error: "Failed to create leasing rate",
      status: 500,
    };
  }
};

const getLeasingRatesEntries = async (filter = {}) => {
  try {
    let query = "SELECT * FROM LeasingRates";
    const values = [];

    if (filter.id) {
      query += " WHERE ID = ?";
      values.push(filter.id);
    } else if (filter.category) {
      query += " WHERE Category = ?";
      values.push(filter.category);
      if (filter.period) {
        query += " AND Period = ?";
        values.push(filter.period);
      }
    }

    const [rows] = await pool.execute(query, values);

    if (rows.length === 0) {
      return {
        success: false,
        message: "No rates found",
        status: 404,
      };
    }

    return {
      success: true,
      data: rows,
      status: 200,
    };
  } catch (error) {
    console.error("Error fetching leasing rates:", error);
    return {
      success: false,
      error: "Failed to fetch leasing rates entries",
      status: 500,
    };
  }
};

const updateLeasingRateEntry = async (id, updates) => {
  try {
    if (!id) {
      return {
        success: false,
        error: "ID is required",
        status: 400,
      };
    }

    if (!updates.period && !updates.rate) {
      return {
        success: false,
        error: "At least one field (period or rate) is required to update",
        status: 400,
      };
    }

    const fields = [];
    const values = [];

    if (updates.period) {
      fields.push("Period = ?");
      values.push(updates.period);
    }
    if (updates.rate !== undefined) {
      fields.push("Rate = ?");
      values.push(updates.rate);
    }

    if (updates.residual !== undefined) {
      fields.push("Residual = ?");
      values.push(updates.residual);
    }

    if (updates.insurance !== undefined) {
      fields.push("Insurance = ?");
      values.push(updates.insurance);
    }

    if (fields.length === 0) {
      return {
        success: false,
        error: "No fields to update",
        status: 400,
      };
    }

    values.push(id);

    const query = `
      UPDATE LeasingRates
      SET ${fields.join(", ")}
      WHERE ID = ?
    `;

    const [result] = await pool.execute(query, values);

    if (result.affectedRows > 0) {
      return {
        success: true,
        message: "Leasing rate updated successfully",
        status: 200,
      };
    } else {
      return {
        success: false,
        message: "No matching leasing rate found",
        status: 404,
      };
    }
  } catch (error) {
    console.error("Error updating leasing rate:", error);
    return {
      success: false,
      error: "Failed to update leasing rate",
      status: 500,
    };
  }
};

const deleteLeasingRateEntry = async (id) => {
  try {
    if (!id) {
      return {
        success: false,
        error: "ID is required",
        status: 400,
      };
    }

    const [result] = await pool.execute(
      `
        DELETE FROM LeasingRates
        WHERE ID = ?
      `,
      [id]
    );

    if (result.affectedRows > 0) {
      return {
        success: true,
        message: "Leasing rate deleted successfully",
        status: 200,
      };
    } else {
      return {
        success: false,
        message: "No matching leasing rate found",
        status: 404,
      };
    }
  } catch (error) {
    console.error("Error deleting leasing rate:", error);
    return {
      success: false,
      error: "Failed to delete leasing rate",
      status: 500,
    };
  }
};

const endVerification = async (userPhone, status = "Verified") => {
  try {
    // Ensure only 'Verified' or 'Verified' can be used as the status
    if (!["Verified", "Verified"].includes(status)) {
      throw new Error("Invalid status. Must be 'Verified' or 'Verified'.");
    }

    // Update the most recent verification code for the user
    const [result] = await pool.execute(
      `
      UPDATE VerificationCodes
      SET Status = ?
      WHERE Convo = ? AND Status = 'Sent'
      `,
      [status, userPhone]
    );

    if (result.affectedRows === 0) {
      return {
        success: false,
        message: "No active verification code to update.",
      };
    }

    return { success: true, message: `Verification code marked as ${status}.` };
  } catch (error) {
    console.error("Error ending verification process:", error);
    throw new Error("Failed to end the verification process.");
  }
};

async function getUserData() {
  try {
    const [rows] = await pool.execute(
      `
      SELECT 
        B.Convo, 
        B.RFC, 
        B.HomeAddress, 
        B.TermsAccepted, 
        B.Timestamp, 
        B.Name,
        V.Code AS Nip,
        JSON_UNQUOTE(JSON_EXTRACT(B.Response, '$.respuesta.persona.encabezado.numeroReferenciaOperador')) AS numeroReferenciaOperador,
        JSON_UNQUOTE(JSON_EXTRACT(B.Response, '$.respuesta.persona.encabezado.numeroControlConsulta')) AS numeroControlConsulta
      FROM 
        Buro B
      LEFT JOIN 
        VerificationCodes V ON B.Convo = V.Convo
      WHERE
        B.Exported = FALSE
      `
    );

    return rows;
  } catch (error) {
    console.error("Error retrieving user data:", error);
    throw new Error("Failed to retrieve user data.");
  }
}

async function markAsExported(convos) {
  try {
    const formattedConvos = convos.join(",");
    await pool.execute(
      `
      UPDATE Buro
      SET Exported = TRUE
      WHERE Convo IN (${formattedConvos})
      `
    );
  } catch (error) {
    console.error("Error marking records as exported:", error);
    throw new Error("Failed to mark records as exported.");
  }
}

const getChatDetails = async (userPhone) => {
  try {
    const query = `
      SELECT 
        ID, 
        Origin, 
        Message, 
        DATE_FORMAT(Timestamp, '%Y-%m-%d %H:%i:%s') AS Timestamp
      FROM Messages
      WHERE Convo = ?
      ORDER BY Timestamp DESC
    `;

    const [rows] = await pool.execute(query, [userPhone]);

    if (rows.length === 0) {
      return {
        success: false,
        message: "No chat details found",
        status: 404,
      };
    }

    return {
      success: true,
      data: rows.reverse(),
      status: 200,
    };
  } catch (error) {
    console.error("Error fetching chat details:", error);
    return {
      success: false,
      error: "Failed to fetch chat details",
      status: 500,
    };
  }
};

const getDocumentsByConvo = async (convoId) => {
  try {
    if (!convoId) {
      return {
        success: false,
        error: "Convo ID is required",
        status: 400,
      };
    }

    const query = `
      SELECT ID, Document, Type FROM Documents WHERE Convo = ?
    `;

    const [rows] = await pool.execute(query, [convoId]);

    if (rows.length === 0) {
      return {
        success: false,
        message: "No documents found for this Convo ID",
        status: 404,
      };
    }

    return {
      success: true,
      data: rows,
      status: 200,
    };
  } catch (error) {
    console.error("Error fetching documents:", error);
    return {
      success: false,
      error: "Failed to fetch documents",
      status: 500,
    };
  }
};

const getDocumentsByEstatus = async (convoId) => {
  try {
    if (!convoId) {
      return {
        success: false,
        error: "Convo ID is required",
        status: 400,
      };
    }

    const query = `
      SELECT ID, Type, Status
      FROM Documents
      WHERE Convo = ?
    `;

    const [rows] = await pool.execute(query, [convoId]);

    if (rows.length === 0) {
      return {
        success: false,
        message: "No documents found for this Convo ID",
        status: 404,
      };
    }

    return {
      success: true,
      data: rows,
      status: 200,
    };
  } catch (error) {
    console.error("Error fetching documents:", error);
    return {
      success: false,
      error: "Failed to fetch documents",
      status: 500,
    };
  }
};

const getDocumentDetails = async (documentId) => {
  try {
    if (!documentId) {
      return {
        success: false,
        error: "Document ID is required",
        status: 400,
      };
    }

    const query = `
      SELECT doc_type, resultado FROM Extraccion WHERE document_id = ?
    `;

    const [rows] = await pool.execute(query, [documentId]);

    if (rows.length === 0) {
      return {
        success: false,
        message: "No details found for the provided Document ID",
        status: 404,
      };
    }

    return {
      success: true,
      data: rows,
      status: 200,
    };
  } catch (error) {
    console.error("Error fetching document details:", error);
    return {
      success: false,
      error: "Failed to fetch document details",
      status: 500,
    };
  }
};

const saveUnstructuredExtraction = async (
  userPhone,
  documentId,
  docType,
  resultado,
  status
) => {
  try {
    // console.log('Values:', { userPhone, documentId, docType, resultado, status });
    const query = `
      INSERT INTO unstructured_extraction (Convo, document_id, doc_type, resultado, status)
      VALUES (?, ?, ?, ?, ?);
    `;

    const values = [
      userPhone,
      documentId,
      docType,
      JSON.stringify(resultado),
      status,
    ];

    const [result] = await pool.execute(query, values);
    return result;
  } catch (error) {
    console.error("Error saving unstructured extraction data:", error);
    throw error;
  }
};

const getResponseBuro = async (userPhone) => {
  try {
    const [rows] = await pool.execute(
      `
      SELECT Response
      FROM Buro
      WHERE Convo = ?
      `,
      [userPhone]
    );

    return rows.length > 0 ? rows[0].Response : null;
  } catch (error) {
    console.error("Error fetching buro response:", error);
    throw new Error("Failed to fetch buro response.");
  }
};

const getResponseBlacklist = async (userPhone) => {
  try {
    const [rows] = await pool.execute(
      `
      SELECT BlacklistResponse
      FROM Buro
      WHERE Convo = ?
      `,
      [userPhone]
    );

    // Retornar la columna correcta: BlacklistResponse
    return rows.length > 0 ? rows[0].BlacklistResponse : null;
  } catch (error) {
    console.error("Error fetching buro response:", error);
    throw new Error("Failed to fetch buro response.");
  }
};

const getResponseDoc = async (convoId) => {
  try {
    const [rows] = await pool.execute(
      `
      SELECT ResponseDoc
      FROM Buro
      WHERE Convo = ?
      `,
      [convoId]
    );

    console.log(`Doc Buro get for ${convoId}.`);

    if (rows.length === 0) {
      // No se encontró
      return {
        success: false,
        status: 404,
        message: "Documento no encontrado",
      };
    }

    // Si encontraste algo:
    return {
      success: true,
      status: 200,
      data: rows[0].ResponseDoc, // el BLOB en la columna ResponseDoc
    };
  } catch (error) {
    console.error("Error al obtener ResponseDoc:", error);
    return {
      success: false,
      status: 500,
      message: "Error en la base de datos",
    };
  }
};

const updateResponseDoc = async (userPhone, responseDoc) => {
  try {
    await pool.execute(
      `
      UPDATE Buro
      SET ResponseDoc = ?
      WHERE Convo = ?
      `,
      [responseDoc, userPhone]
    );

    console.log(`Buro doc updated for ${userPhone}.`);
    return true;
  } catch (error) {
    console.error("Error updating Buro doc:", error);
    throw new Error("Failed to update Buro doc.");
  }
};

const getBlacklistDoc = async (convoId) => {
  try {
    const [rows] = await pool.execute(
      `
      SELECT BlacklistDoc
      FROM Buro
      WHERE Convo = ?
      `,
      [convoId]
    );

    console.log(`Doc Buro get for ${convoId}.`);

    if (rows.length === 0) {
      // No se encontró
      return {
        success: false,
        status: 404,
        message: "Documento no encontrado",
      };
    }

    // Si encontraste algo:
    return {
      success: true,
      status: 200,
      data: rows[0].BlacklistDoc, // el BLOB en la columna ResponseDoc
    };
  } catch (error) {
    console.error("Error al obtener BlacklistDoc:", error);
    return {
      success: false,
      status: 500,
      message: "Error en la base de datos",
    };
  }
};

const updateBlacklistDoc = async (userPhone, pdfBuffer) => {
  try {
    await pool.execute(
      `
      UPDATE Buro
      SET BlacklistDoc = ?
      WHERE Convo = ?
      `,
      [pdfBuffer, userPhone]
    );
    console.log(`BlacklistDoc updated for userPhone=${userPhone}.`);
    return true;
  } catch (error) {
    console.error("Error updating BlacklistDoc:", error);
    throw new Error("Failed to update BlacklistDoc.");
  }
};

async function resetUserData(userPhone) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    await connection.execute(`DELETE FROM Buro WHERE Convo = ?`, [userPhone]);

    await connection.execute(`DELETE FROM shareholders WHERE Convo = ?`, [userPhone]);

    await connection.execute(`DELETE FROM contact_shareholders WHERE convo = ?`, [userPhone]); 

    await connection.execute(`DELETE FROM Convos WHERE userPhone = ?`, [
      userPhone,
    ]);

    await connection.execute(`DELETE FROM Cotizaciones WHERE Convo = ?`, [
      userPhone,
    ]);

    await connection.execute(`DELETE FROM Documents WHERE Convo = ?`, [
      userPhone,
    ]);

    await connection.execute(`DELETE FROM Messages WHERE Convo = ?`, [
      userPhone,
    ]);

    await connection.execute(`DELETE FROM Onboarding WHERE Convo = ?`, [
      userPhone,
    ]);

    await connection.execute(`DELETE FROM VerificationCodes WHERE Convo = ?`, [
      userPhone,
    ]);

    await connection.commit();
    return true;
  } catch (error) {
    await connection.rollback();
    console.error("Error resetting user data:", error);
    throw new Error("Failed to reset user data.");
  } finally {
    connection.release();
  }
}

const createCategory = async (req, res) => {
  try {
    const { title, description } = req.body;
    if (!title) {
      return res
        .status(400)
        .json({ success: false, message: "El título es obligatorio." });
    }
    const [result] = await pool.execute(
      `INSERT INTO Categorias (title, description) VALUES (?, ?)`,
      [title, description || null]
    );
    return res.status(201).json({
      success: true,
      id: result.insertId,
      message: "Categoría creada exitosamente.",
    });
  } catch (error) {
    console.error("Error al crear la categoría:", error);
    return res
      .status(500)
      .json({ success: false, message: "Error al crear la categoría." });
  }
};

const getCategories = async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT id, title, description FROM Categorias"
    );
    return res.status(200).json({ success: true, data: rows });
  } catch (error) {
    console.error("Error al obtener las categorías:", error);
    return res
      .status(500)
      .json({ success: false, message: "Error al obtener las categorías." });
  }
};

const getCategoryById = async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await pool.execute(
      "SELECT id, title, description FROM Categorias WHERE id = ?",
      [id]
    );
    if (rows.length === 0) {
      return res
        .status(404)
        .json({ success: false, message: "Categoría no encontrada." });
    }
    return res.status(200).json({ success: true, data: rows[0] });
  } catch (error) {
    console.error("Error al obtener la categoría:", error);
    return res
      .status(500)
      .json({ success: false, message: "Error al obtener la categoría." });
  }
};

const updateCategory = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, description } = req.body;
    const [result] = await pool.execute(
      `UPDATE Categorias SET title = ?, description = ? WHERE id = ?`,
      [title, description || null, id]
    );
    if (result.affectedRows === 0) {
      return res
        .status(404)
        .json({ success: false, message: "Categoría no encontrada." });
    }
    return res
      .status(200)
      .json({ success: true, message: "Categoría actualizada exitosamente." });
  } catch (error) {
    console.error("Error al actualizar la categoría:", error);
    return res
      .status(500)
      .json({ success: false, message: "Error al actualizar la categoría." });
  }
};

const deleteCategory = async (req, res) => {
  try {
    const { id } = req.params;
    const [result] = await pool.execute(`DELETE FROM Categorias WHERE id = ?`, [
      id,
    ]);
    if (result.affectedRows === 0) {
      return res
        .status(404)
        .json({ success: false, message: "Categoría no encontrada." });
    }
    return res
      .status(200)
      .json({ success: true, message: "Categoría eliminada exitosamente." });
  } catch (error) {
    console.error("Error al eliminar la categoría:", error);
    return res
      .status(500)
      .json({ success: false, message: "Error al eliminar la categoría." });
  }
};

const getConvosRevision = async () => {
  try {
    console.log('Ejecutando consulta para obtener conversaciones PM...');
    const [rows] = await pool.execute(`
      SELECT userPhone, userName, Status, userMail, regimen, DATE_FORMAT(Timestamp, '%Y-%m-%d %H:%i:%s') Timestamp
      FROM Convos
      WHERE Status IN ('Revision_PM', 'Revision_onboarding')
    `);

    return {
      success: true,
      status: 200,
      data: rows,
    };
  } catch (error) {
    console.error('Error al buscar conversaciones PM:', error);
    return {
      success: false,
      status: 500,
      message: 'Error al buscar conversaciones PM',
    };
  }
};

const getDocumentIdsWithoutExtraction = async () => {
  const [rows] = await pool.execute(`
    SELECT id
    FROM Documents d
    WHERE NOT EXISTS (
      SELECT 1
      FROM Extraccion e
      WHERE e.document_id = d.id
    );
  `);
  return rows.map(row => row.id);
}

module.exports = {
  findOrCreateConvo,
  updateConvoStatus,
  updateConvoUserName,
  checkForUserDocument,
  saveMessage,
  getUserName,
  getRecentMessages,
  createDictionaryEntry,
  updateDictionaryEntry,
  deleteDictionaryEntry,
  getDictionaryEntries,
  createLeasingRateEntry,
  getLeasingRatesEntries,
  updateLeasingRateEntry,
  deleteLeasingRateEntry,
  findOrCreateBuro,
  endVerification,
  getUserData,
  markAsExported,
  getChatDetails,
  getDocumentsByConvo,
  getDocumentDetails,
  saveUnstructuredExtraction,
  getResponseBuro,
  getDocumentsByEstatus,
  getResponseDoc,
  updateResponseDoc,
  getResponseBlacklist,
  updateBlacklistDoc,
  resetUserData,
  createCategory,
  getCategories,
  getCategoryById,
  updateCategory,
  deleteCategory,
  getBlacklistDoc,
  getConvosRevision,
  getDocumentIdsWithoutExtraction
};
