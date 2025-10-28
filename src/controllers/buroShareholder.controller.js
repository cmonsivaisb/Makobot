const pool = require('../configs/db');
const { findOrCreateConvo } = require('../controllers/webhook.controller');

async function findOrCreateBuroShareholder(userPhone) {
    try {
        await findOrCreateConvo({ userPhone });
        // Check if a record exists
        const [rows] = await pool.execute(
            `
        SELECT *
        FROM shareholders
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
        INSERT INTO shareholders (Convo)
        VALUES (?)
        `,
            [userPhone]
        );

        // Return the newly created record
        const [newRows] = await pool.execute(
            `
        SELECT *
        FROM shareholders
        WHERE Convo = ?
        `,
            [userPhone]
        );

        return newRows[0];
    } catch (error) {
        console.error("Error finding or creating shareholder buro:", error);
        throw new Error("Failed to find or create shareholder buro.");
    }
}

async function updateBuroShareholder(userPhone, updatedData) {
    try {
        // Limpieza: Si el campo a actualizar es Accionista_number, solo deja números
        if (updatedData.hasOwnProperty("Accionista_number") && typeof updatedData["Accionista_number"] === "string") {
            updatedData["Accionista_number"] = updatedData["Accionista_number"].replace(/\D/g, "");
        }
        // Filter out fields with null, undefined, or empty values
        const filteredData = Object.keys(updatedData)
            .filter(
                (key) =>
                    key !== "Message" &&
                    updatedData[key] !== null &&
                    updatedData[key] !== undefined &&
                    updatedData[key] !== ""
            )
            .reduce((obj, key) => {
                obj[key] = updatedData[key];
                return obj;
            }, {});

        // If there's no valid data to update, exit early
        if (Object.keys(filteredData).length === 0) {
            throw new Error("No valid data provided to update.");
        }

        // Build the update query dynamically
        const fields = Object.keys(filteredData)
            .map((field) => `${field} = ?`)
            .join(", ");
        const values = Object.values(filteredData);

        // Add userPhone to the end for the WHERE clause
        values.push(userPhone);

        // Execute the update query
        await pool.execute(
            `
        UPDATE shareholders
        SET ${fields}
        WHERE Convo = ?
        `,
            values
        );

        return true;
    } catch (error) {
        console.error("Error updating shareholder Buro:", error);
        throw new Error("Failed to update shareholder Buro.");
    }
}

const isBuroShareholderDataValid = async (userPhone) => {
    try {
        const [rows] = await pool.execute(
            `
        SELECT valid
        FROM shareholders
        WHERE Convo = ?
        `,
            [userPhone]
        );

        return rows.length > 0 ? rows[0].valid : null;
    } catch (error) {
        console.error("Error retrieving valid buro shareholder:", error);
        throw new Error("Failed to retrieve valid buro shareholder.");
    }
}

async function updateSharehoderNumber(userPhone, number) {
    try {
        const [result] = await pool.execute(
            `
            UPDATE shareholders
            SET Accionista_number = ?
            WHERE Convo = ?
        `,
            [number, userPhone]
        );

        // Check if any row was updated
        if (result.affectedRows === 0) {
            return { success: false, message: 'No record found to update' };
        }

        return { success: true, message: 'Shareholder number updated successfully' };
    } catch (error) {
        console.error('Error updating Shareholder number:', error);
        return { success: false, error };
    }
}

async function getShareholderNumber(userPhone) {
    try {
        const [rows] = await pool.execute(
            `
        SELECT Accionista_number
        FROM shareholders
        WHERE Convo = ?
        `,
            [userPhone]
        );

        return rows.length > 0 ? rows[0].Accionista_number : null;
    } catch (error) {
        console.error("Error retrieving Accionista_number:", error);
        throw new Error("Failed to retrieve Accionista_number.");
    }
}

async function updateShareholderMail(userPhone, Mail) {
    try {
        const [result] = await pool.execute(
            `
            UPDATE Sahreholders
            SET Mail = ?
            WHERE Convo = ?
        `,
            [Mail, userPhone]
        );

        // Check if any row was updated
        if (result.affectedRows === 0) {
            return { success: false, message: 'No record found to update' };
        }

        return { success: true, message: 'Shareholder Mail updated successfully' };
    } catch (error) {
        console.error('Error updating Shareholder Mail:', error);
        return { success: false, error };
    }
};

async function getShareholderMail(userPhone) {
    try {
        const [rows] = await pool.execute(
            `
        SELECT Mail
        FROM shareholders
        WHERE Convo = ?
        `,
            [userPhone]
        );

        return rows.length > 0 ? rows[0].Mail : null;
    } catch (error) {
        console.error("Error retrieving userMail:", error);
        throw new Error("Failed to retrieve userMail.");
    }
};

async function updateShareholderName(userPhone, Name) {
    try {
        const [result] = await pool.execute(
            `
            UPDATE shareholders
            SET Name = ?
            WHERE Convo = ?
        `,
            [Name, userPhone]
        );

        // Check if any row was updated
        if (result.affectedRows === 0) {
            return { success: false, message: 'No record found to update' };
        }

        return { success: true, message: 'Shareholder Name updated successfully' };
    } catch (error) {
        console.error('Error updating Shareholder Name:', error);
        return { success: false, error };
    }
};

async function getShareholderName(userPhone) {
    try {
        const [rows] = await pool.execute(
            `
        SELECT Name
        FROM shareholders
        WHERE Convo = ?
        `,
            [userPhone]
        );

        return rows.length > 0 ? rows[0].Name : null;
    } catch (error) {
        console.error("Error retrieving userName:", error);
        throw new Error("Failed to retrieve userName.");
    }
}

async function updateShareholderMail(userPhone, Mail) {
    try {
        await pool.execute(
            `
        UPDATE shareholders
        SET Mail = ?
        WHERE Convo = ?
        `,
            [Mail, userPhone]
        );

        console.log(`userMail updated for ${userPhone}.`);
        return true;
    } catch (error) {
        console.error("Error updating userMail:", error);
        throw new Error("Failed to update userMail.");
    }
};

const getShareholderResponseBuro = async (userPhone) => {
  try {
    const [rows] = await pool.execute(
      `
      SELECT Response
      FROM shareholders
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

const getShareholderResponseBlacklist = async (userPhone) => {
  try {
    const [rows] = await pool.execute(
      `
      SELECT BlacklistResponse
      FROM shareholders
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

const updateShareholderResponseDoc = async (userPhone, responseDoc) => {
  try {
    await pool.execute(
      `
      UPDATE shareholders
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

const updateShareholderBlacklistDoc = async (userPhone, pdfBuffer) => {
  try {
    await pool.execute(
      `
      UPDATE shareholders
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

const getShareholderBuroDoc = async (userPhone) => {
  try {
    const [rows] = await pool.execute(
      `
      SELECT ResponseDoc
      FROM shareholders
      WHERE Convo = ?
      `,
      [userPhone]
    );

    if (rows.length === 0) {
      return { ResponseDoc: null };
    }

    return {
      ResponseDoc: rows[0].ResponseDoc
    };
  } catch (error) {
    console.error("Error fetching shareholder docs:", error);
    throw new Error("Failed to fetch shareholder docs.");
  }
}

const getShareholderBlacklistDoc = async (userPhone) => {
  try {
    const [rows] = await pool.execute(
      `
      SELECT BlacklistDoc
      FROM shareholders
      WHERE Convo = ?
      `,
      [userPhone]
    );

    if (rows.length === 0) {
      return { BlacklistDoc: null };
    }

    return {
      BlacklistDoc: rows[0].BlacklistDoc
    };
  } catch (error) {
    console.error("Error fetching shareholder docs:", error);
    throw new Error("Failed to fetch shareholder docs.");
  }
}

const getShareholderData = async (userPhone) => {
  try {
    const [rows] = await pool.execute(
      `
      SELECT ID, Convo, Accionista_number, Name, Mail, Birthday, RFC, HomeAddress
      FROM shareholders
      WHERE Convo = ?
      `,
      [userPhone]
    );

    if (rows.length === 0) {
      return { status: 404, message: 'Shareholder not found', data: null };
    }

    return { status: 200, data: rows[0] };
  } catch (error) {
    console.error("Error fetching shareholder data:", error);
    throw new Error("Failed to fetch shareholder data.");
  }
}

const getShareholdersData = async () => {
    try {
        const [rows] = await pool.execute(
            `
            SELECT 
                sh.ID,
                sh.Convo,
                sh.Accionista_number,
                sh.Birthday,
                sh.RFC,
                sh.HomeAddress,
                sh.MailValidated,
                sh.TermsAccepted,
                sh.Name,
                sh.Mail,
                sh.valid,
                sh.Exported,
                sh.Accionista_number_confirm,
                cs.id AS contact_id, 
                cs.confirmation, 
                cs.status AS contact_status
            FROM shareholders sh
            LEFT JOIN contact_shareholders cs
                ON sh.Convo = cs.convo
                AND sh.Accionista_number = cs.accionista_number
            `
        );

        if (rows.length === 0) {
        return { status: 204, message: 'No shareholders data found', data: [] };
        }
        return { status: 200, data: rows };
    } catch (error) {
        console.error("Error fetching shareholder data:", error);
        throw new Error("Failed to fetch shareholder data.");
    }
}

module.exports = {
    findOrCreateBuroShareholder,
    updateBuroShareholder,
    isBuroShareholderDataValid,
    getShareholderNumber,
    updateSharehoderNumber,
    updateShareholderMail,
    getShareholderMail,
    updateShareholderName,
    updateShareholderMail,
    getShareholderName,
    getShareholderResponseBuro,
    getShareholderResponseBlacklist,
    updateShareholderResponseDoc,
    updateShareholderBlacklistDoc,
    getShareholderBuroDoc,
    getShareholderBlacklistDoc,
    getShareholderData,
    getShareholdersData
};