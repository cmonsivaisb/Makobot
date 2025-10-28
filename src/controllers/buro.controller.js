const pool = require('../configs/db');
const crypto = require('crypto');

/**
 * @returns {Promise<Buffer>} clave de cifrado
 */
async function getEncryptionKey() {
  const sel = `
    SELECT variable_value
      FROM Credenciales
    WHERE variable_name = 'BURO_ENCRYPTION_KEY'
  `;
  const [rows] = await pool.execute(sel);
  if (rows.length) {
    return Buffer.from(rows[0].variable_value, 'hex');
  }

  const key = crypto.randomBytes(32);
  const ins = `
    INSERT INTO Credenciales(variable_name, variable_value)
    VALUES('BURO_ENCRYPTION_KEY', ?)
  `;
  await pool.execute(ins, [ key.toString('hex') ]);
  return key;
}

/**
 * Encripta el texto usando AES-256-CBC con IV aleatorio.
 * @param {string} text 
 * @returns {Promise<string>}
 */
async function encrypt(text) {
  const key = await getEncryptionKey();
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(text, 'utf8'),
    cipher.final()
  ]);
  return iv.toString('hex') + ':' + encrypted.toString('hex');
}

/**
 * Desencriptado
 * @param {string} data 
 * @returns {Promise<string>}
 */
async function decrypt(data) {
  const [ivHex, encHex] = data.split(':');
  const iv = Buffer.from(ivHex, 'hex');
  const encrypted = Buffer.from(encHex, 'hex');
  const key = await getEncryptionKey();
  const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final()
  ]);
  return decrypted.toString('utf8');
}

const isBuroDataValid = async (userPhone) => {
    try {
      const [rows] = await pool.execute(
        `
        SELECT valid
        FROM Buro
        WHERE Convo = ?
        `,
        [userPhone]
      );
  
      return rows.length > 0 ? rows[0].valid : null;
    } catch (error) {
      console.error("Error retrieving valid:", error);
      throw new Error("Failed to retrieve valid.");
    }
}

async function updateBuro(userPhone, updatedData) {
    try {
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
        UPDATE Buro
        SET ${fields}
        WHERE Convo = ?
        `,
        values
      );

      // Si se está actualizando el nombre, también actualizar en la tabla Convos
      if (filteredData.Name) {
        const { updateConvoUserName } = require('./webhook.controller');
        await updateConvoUserName({ 
          userPhone: userPhone, 
          newUserName: filteredData.Name 
        });
        console.log(`✅ Nombre actualizado en Convos: ${filteredData.Name}`);
      }
  
      return true;
    } catch (error) {
      console.error("Error updating Buro:", error);
      throw new Error("Failed to update Buro.");
    }
}

const verifyCode = async (userPhone, code, verified = false) => {
  try {
    // Check if the code matches and is still valid
    const [rows] = await pool.execute(
      `
      SELECT * 
      FROM VerificationCodes
      WHERE Convo = ? AND Code = ?
      `,
      [userPhone, code]
    );

    if (rows.length === 0) {
      return { success: false, message: "Invalid or Verified code." };
    }

    const verification = rows[0];
    const timestamp = new Date(verification.Timestamp);
    const now = new Date();
    const diffMinutes = (now - timestamp) / 1000 / 60; // Difference in minutes

    if (diffMinutes > 3) {
      // Mark the code as expired if more than 3 minutes have passed
      await pool.execute(
        `
        UPDATE VerificationCodes
        SET Status = 'Expired'
        WHERE Convo = ?
        `,
        [userPhone]
      );
      return { success: false, message: "Code has expired. Please request a new one." };
    }
    if (verified){
      await pool.execute(
        `
        UPDATE VerificationCodes
        SET Status = 'Verified'
        WHERE ID = ?
        `,
        [verification.ID]
      );
      return { success: true, message: "Code verified successfully." };
    }
    // Update the code status to Verified

    return { success: true, message: "Code correct." };
  } catch (error) {
    console.error("Error verifying code:", error);
    throw new Error("Failed to verify code.");
  }
}

const getStatusCode = async (userPhone) => {
  try {
    // Check if a record exists
    const [rows] = await pool.execute(
      `
      SELECT Status 
      FROM VerificationCodes
      WHERE Convo = ? AND Status = 'Waiting'
      `,
      [userPhone]
    );

    if (rows.length > 0) {
      // Return the existing record
      return true;
    }
    return false;
  } catch (error) {
    console.error("Error find status code:", error);
    throw new Error("Failed to find code.");
  }
}

const getStatusFromCode = async (userPhone, code) => {
  try {
    const [rows] = await pool.execute(
      `
      SELECT Status
      FROM VerificationCodes
      WHERE Convo = ? AND Code = ?
      `,
      [userPhone, code]
    );
    if (rows.length > 0) {
      return rows[0].Status;
    }
    return null;
  } catch (error) {
    console.error("Error getting code status:", error);
    throw new Error("Failed to get code status.");
  }
}

const updateCodeStatus = async (userPhone, code) => {
  try {
    // Update the code status to 'Waiting'
    const [rows] = await pool.execute(
      `
      UPDATE VerificationCodes
      SET Status = 'Waiting'
      WHERE Convo = ? AND Code = ?
      `,
      [userPhone, code]
    );

    if (rows.length > 0) {
      // Return the existing record
      return true;
    }
    return false;
  } catch (error) {
    console.error("Error find status code:", error);
    throw new Error("Failed to find code.");
  }
}

const findOrCreateVerificationCode = async (userPhone) => {
  try {
    // Check if a record exists
    const [rows] = await pool.execute(
      `
      SELECT * 
      FROM VerificationCodes
      WHERE Convo = ? AND Status = 'Sent'
      `,
      [userPhone]
    );

    if (rows.length > 0) {
      // Return the existing record
      return rows[0];
    }

    // Generate a random 6-digit code
    const newCode = Math.floor(100000 + Math.random() * 900000).toString();

    // Create a new record if none exists
    await pool.execute(
      `
      INSERT INTO VerificationCodes (Convo, Code)
      VALUES (?, ?)
      `,
      [userPhone, newCode]
    );

    // Return the newly created record
    const [newRows] = await pool.execute(
      `
      SELECT * 
      FROM VerificationCodes
      WHERE Convo = ? AND Code = ?
      `,
      [userPhone, newCode]
    );

    return newRows[0];
  } catch (error) {
    console.error("Error finding or creating verification code:", error);
    throw new Error("Failed to find or create verification code.");
  }
}

const ongoingOnboarding = async (userPhone) => {
  try {
    // Query the Onboarding table for the given Convo
    const [rows] = await pool.execute(
      `
      SELECT Status
      FROM Onboarding
      WHERE Convo = ?
      `,
      [userPhone]
    );

    // Check if a record exists and if the status is "On Hold"
    if (rows.length > 0 && rows[0].Status === 'En proceso') {
      return true; // Onboarding is ongoing
    }

    return false; // Onboarding is not ongoing or does not exist
  } catch (error) {
    console.error('Error checking ongoing onboarding:', error);
    throw new Error('Failed to check onboarding status.');
  }
}

async function increaseFailedAttempts(userPhone) {
  const [rows] = await pool.execute(
    `SELECT ID, FailedAttempts FROM VerificationCodes WHERE Convo = ? AND Status IN ('Sent','Waiting') ORDER BY ID DESC LIMIT 1`,
    [userPhone]
  );

  if (!rows.length) {
    // No existe registro, devuelves 0 o lo que prefieras
    return 0;
  }

  const { ID, FailedAttempts } = rows[0];
  const newAttempts = (FailedAttempts || 0) + 1;

  await pool.execute(
    `UPDATE VerificationCodes SET FailedAttempts = ? WHERE ID = ?`,
    [newAttempts, ID]
  );

  return newAttempts;
}

async function resetFailedAttempts(userPhone) {
  const [rows] = await pool.execute(
    `SELECT ID FROM VerificationCodes WHERE Convo = ? AND Status IN ('Sent','Waiting') ORDER BY ID DESC LIMIT 1`,
    [userPhone]
  );

  if (!rows.length) {
    return;
  }

  const { ID } = rows[0];

  await pool.execute(
    `UPDATE VerificationCodes SET FailedAttempts = 0 WHERE ID = ?`,
    [ID]
  );
}

/**
 * Actualiza o inserta la contraseña de BURO_PASSWORD en la base de datos,
 * cifrándola inline con encrypt().
 * @param {string} newPassword
 * @returns {Promise<boolean>}
 */
async function updateBuroPassword(newPassword) {
  const cipherText = await encrypt(newPassword);

  const query = `
    INSERT INTO Credenciales (variable_name, variable_value)
    VALUES('BURO_PASSWORD', ?)
    ON DUPLICATE KEY UPDATE
      variable_value = VALUES(variable_value)
  `;
  const [result] = await pool.execute(query, [cipherText]);

  return result.affectedRows > 0;
}

/**
 * Obtiene y desencripta la contraseña de BURO_PASSWORD.
 * @returns {Promise<string|null>}
 */
async function getBuroPassword() {
  const query = `
    SELECT variable_value
      FROM Credenciales
    WHERE variable_name = 'BURO_PASSWORD'
  `;
  const [rows] = await pool.execute(query);
  if (!rows.length) return null;
  return await decrypt(rows[0].variable_value);
}

/**
 * Inserta o actualiza la contraseña de PM en Credenciales.
 * @param {string} newPassword
 * @returns {Promise<boolean>}
 */
async function updateBuroPasswordPM(newPassword) {
  const cipherText = await encrypt(newPassword);
  const query = `
    INSERT INTO Credenciales (variable_name, variable_value)
    VALUES('BURO_PASSWORD_PM', ?)
    ON DUPLICATE KEY UPDATE
      variable_value = VALUES(variable_value)
  `;
  const [result] = await pool.execute(query, [cipherText]);
  return result.affectedRows > 0;
}

/**
 * Recupera y desencripta la contraseña de PM.
 * @returns {Promise<string|null>}
 */
async function getBuroPasswordPM() {
  const query = `
    SELECT variable_value
      FROM Credenciales
    WHERE variable_name = 'BURO_PASSWORD_PM'
  `;
  const [rows] = await pool.execute(query);
  if (!rows.length) return null;
  return await decrypt(rows[0].variable_value);
}

module.exports = {
    isBuroDataValid,
    updateBuro,
    verifyCode,
    findOrCreateVerificationCode,
    ongoingOnboarding,
    getStatusCode,
    updateCodeStatus,
    increaseFailedAttempts,
    resetFailedAttempts,
    getStatusFromCode,
    updateBuroPassword,
    getBuroPassword,
    updateBuroPasswordPM,
    getBuroPasswordPM
};