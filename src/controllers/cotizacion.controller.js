const pool = require('../configs/db');

async function findOrCreateCotizacion(userPhone) {
    try {
        // Check if a record exists
        const [rows] = await pool.execute(
        `
            SELECT ID, Convo, Modelo, Marca, Precio, Categoria, Tipo
            FROM Cotizaciones
            WHERE Convo = ? AND Status = 'En Proceso'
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
            INSERT INTO Cotizaciones (Convo, Categoria)
            VALUES (?, NULL)
        `,
        [userPhone]
        );

        // Return the newly created record
        const [newRows] = await pool.execute(
        `
            SELECT ID, Convo, Modelo, Marca, Precio, Categoria, Tipo
            FROM Cotizaciones
            WHERE Convo = ? AND Status = 'En Proceso'
        `,
        [userPhone]
        );

        return newRows[0];
    } catch (error) {
        console.error("Error finding or creating cotización:", error);
        throw new Error("Failed to find or create cotización.");
    }
};

async function getUserCompany(userPhone) {
    try {
      const [rows] = await pool.execute(
        `
            SELECT userCompany
            FROM Convos
            WHERE userPhone = ?
        `,
        [userPhone]
      );
  
        return rows.length > 0 ? rows[0].userCompany : null;
    } catch (error) {
        console.error("Error retrieving userCompany:", error);
        throw new Error("Failed to retrieve userCompany.");
    }
};

async function getUserMail(userPhone) {
    try {
      const [rows] = await pool.execute(
        `
        SELECT userMail
        FROM Convos
        WHERE userPhone = ?
        `,
        [userPhone]
      );
  
      return rows.length > 0 ? rows[0].userMail : null;
    } catch (error) {
      console.error("Error retrieving userMail:", error);
      throw new Error("Failed to retrieve userMail.");
    }
};

async function getUserRegimen(userPhone) {
    try {
      const [rows] = await pool.execute(
        `
        SELECT regimen
        FROM Convos
        WHERE userPhone = ?
        `,
        [userPhone]
      );
  
      return rows.length > 0 ? rows[0].regimen : null;
    } catch (error) {
      console.error("Error retrieving regimen:", error);
      throw new Error("Failed to retrieve regimen.");
    }
};
  
async function getUserRazon(userPhone) {
    try {
      const [rows] = await pool.execute(
        `
        SELECT razon
        FROM Convos
        WHERE userPhone = ?
        `,
        [userPhone]
      );
      return rows.length > 0 ? rows[0].razon : null;
    } catch (error) {
      console.error("Error retrieving razon social:", error);
      throw new Error("Failed to retrieve razon social.");
    }
};

async function getUserNameConfirmation(userPhone) {
    try {
      const [rows] = await pool.execute(
        `
        SELECT nameTrue
        FROM Convos
        WHERE userPhone = ?
        `,
        [userPhone]
      );
  
      return rows.length > 0 ? rows[0].nameTrue : null;
    } catch (error) {
      console.error("Error retrieving nameTrue:", error);
      throw new Error("Failed to retrieve nameTrue.");
    }
};

async function updateCotizacionCategoria(userPhone, categoria) {
    try {
      let query = `
        UPDATE Cotizaciones
        SET Categoria = ?
      `;
      const values = [categoria];
  
      // If it's a mortgage (Hipoteca), default "Modelo" and "Marca"
      if (categoria === "Hipoteca") {
        query += `, Modelo = ?, Marca = ?`;
        values.push("No aplica para hipoteca", "No aplica para hipoteca");
      }
  
      query += `
        WHERE Convo = ? AND Status = 'En Proceso'
      `;
      values.push(userPhone);
  
      await pool.execute(query, values);
    } catch (error) {
      console.error("Error updating cotización categoria:", error);
      throw new Error("Failed to update cotización categoria.");
    }
};

async function updateCotizacion(userPhone, updatedData) {
  try {
      // Obtén los campos válidos de la tabla Cotizaciones
      const [columns] = await pool.query('SHOW COLUMNS FROM Cotizaciones');
      const validFields = columns.map(col => col.Field);
      
      // Filtra solo los campos válidos y con valores no vacíos (permitir null para limpiar campos)
      const filteredData = Object.keys(updatedData)
          .filter(
              (key) =>
                  key !== "Mensaje" &&
                  validFields.includes(key) &&
                  updatedData[key] !== undefined &&
                  updatedData[key] !== ""
          )
          .reduce((obj, key) => {
              obj[key] = updatedData[key];
              return obj;
          }, {});

      if (Object.keys(filteredData).length === 0) {
          throw new Error("No valid data provided to update.");
      }

      const fields = Object.keys(filteredData)
          .map((field) => `${field} = ?`)
          .join(", ");
      const values = Object.values(filteredData);

      values.push(userPhone);

      await pool.execute(
          `
          UPDATE Cotizaciones
          SET ${fields}
          WHERE Convo = ? AND Status = 'En Proceso'
          `,
          values
      );

      return true;
  } catch (error) {
      console.error("Error updating cotización:", error);
      throw new Error("Failed to update cotización.");
  }
}

async function updateCotizacionPdf(convoId, pdfBuffer) {
    try {
      await pool.execute(
        `
        UPDATE Cotizaciones
        SET PdfFile = ?
        WHERE Convo = ?
        `,
        [pdfBuffer, convoId]
      );
      console.log(`Cotizacion PDF updated for Convo=${convoId}`);
      return true;
    } catch (error) {
      console.error("Error al actualizar el PDF en Cotizaciones:", error);
      throw new Error("Failed to store PDF in database.");
    }
};

async function updateUserCompany(userPhone, userCompany) {
    try {
      await pool.execute(
        `
        UPDATE Convos
        SET userCompany = ?
        WHERE userPhone = ?
        `,
        [userCompany, userPhone]
      );
  
      console.log(`userCompany updated for ${userPhone}.`);
      return true;
    } catch (error) {
      console.error("Error updating userCompany:", error);
      throw new Error("Failed to update userCompany.");
    }
};

  async function updateUserMail(userPhone, userMail) {
    try {
      await pool.execute(
        `
        UPDATE Convos
        SET userMail = ?
        WHERE userPhone = ?
        `,
        [userMail, userPhone]
      );
  
      console.log(`userMail updated for ${userPhone}.`);
      return true;
    } catch (error) {
      console.error("Error updating userMail:", error);
      throw new Error("Failed to update userMail.");
    }
};
  
  async function updateUserRegimen(userPhone, regimen) {
    try {
      await pool.execute(
        `
        UPDATE Convos
        SET regimen = ?
        WHERE userPhone = ?
        `,
        [regimen, userPhone]
      );
  
      console.log(`regimen updated for ${userPhone}.`);
      return true;
    } catch (error) {
      console.error("Error updating regimen:", error);
      throw new Error("Failed to update regimen.");
    }
};
  
  async function updateUserRazon(userPhone, razon) {
    try {
      await pool.execute(
        `
        UPDATE Convos
        SET razon = ?
        WHERE userPhone = ?
        `,
        [razon, userPhone]
      );
  
      console.log(`razon social updated for ${userPhone}.`);
      return true;
    } catch (error) {
      console.error("Error updating razon social:", error);
      throw new Error("Failed to update razon social.");
    }
};

async function updateUserName(userPhone, userName) {
    try {
        const [result] = await pool.execute(
        `
            UPDATE Convos
            SET userName = ?
            WHERE userPhone = ?
        `,
        [userName, userPhone]
        );

        // Check if any row was updated
        if (result.affectedRows === 0) {
        return { success: false, message: 'No record found to update' };
        }
  
        return { success: true, message: 'User Name updated successfully' };
    } catch (error) {
        console.error('Error updating User Name:', error);
        return { success: false, error };
    }
};

async function updateUserNameConfirmation(userPhone) {
    try {
        await pool.execute(
        `
            UPDATE Convos
            SET nameTrue = true
            WHERE userPhone = ?
        `,
        [userPhone]
        );

        console.log(`nameTrue updated for ${userPhone}.`);
        return true;
    } catch (error) {
        console.error("Error updating nameTrue:", error);
        throw new Error("Failed to update nameTrue.");
    }
};

async function fetchCategorias() {
    try {
      const [rows] = await pool.query('SELECT id, title, description FROM Categorias');
      return rows.map(row => ({
        id: row.id,
        title: row.title,
        description: row.description
      }));
    } catch (error) {
      console.error("Error fetching categories:", error);
      return [];
    }
};

async function closeCotizacion(userPhone) {
    try {
      const [result] = await pool.execute(
        `
        UPDATE Cotizaciones
        SET Status = 'Enviado'
        WHERE Convo = ? AND Status = 'En Proceso'
        `,
        [userPhone]
      );
  
      if (result.affectedRows > 0) {
        console.log(`Cotización for user ${userPhone} has been marked as 'Enviado'.`);
        return true; // Success
      } else {
        console.log(`No active cotización found for user ${userPhone}.`);
        return false; // No record to update
      }
    } catch (error) {
      console.error(`Error closing cotización for user ${userPhone}:`, error);
      throw new Error("Failed to close cotización.");
    }
};

async function clearCotizacionFields(userPhone) {
    try {
      await pool.execute(
        `
        UPDATE Cotizaciones
        SET Modelo = NULL, Marca = NULL, Precio = NULL
        WHERE Convo = ? AND Status = 'En Proceso'
        `,
        [userPhone]
      );
      console.log(`Cotización fields cleared for ${userPhone}.`);
      return true;
    } catch (error) {
      console.error("Error clearing cotización fields:", error);
      throw new Error("Failed to clear cotización fields.");
    }
};

module.exports = {
    getUserMail,
    getUserRazon,
    getUserRegimen,
    getUserCompany,
    updateUserName,
    updateUserMail,
    updateUserCompany,
    updateCotizacion,
    updateCotizacionPdf,
    updateCotizacionCategoria,
    updateUserNameConfirmation,
    findOrCreateCotizacion,
    getUserNameConfirmation,
    updateUserRegimen,
    updateUserRazon,
    fetchCategorias,
    closeCotizacion,
    clearCotizacionFields
};