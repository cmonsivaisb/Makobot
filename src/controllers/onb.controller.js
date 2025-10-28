const pool = require('../configs/db');
const { DOCUMENT_STATUS } = require('../helpers/documentsUtils');

const findOrCreateOnboarding = async (userPhone) => {
    try {
      // Check if an entry exists
      const [rows] = await pool.execute(
        `
        SELECT *
        FROM Onboarding
        WHERE Convo = ?
        `,
        [userPhone]
      );
  
      if (rows.length > 0) {
        return rows[0]; // Return the existing record
      }
  
      // Insert a new record if none exists
      await pool.execute(
        `
        INSERT INTO Onboarding (Convo)
        VALUES (?)
        `,
        [userPhone]
      );
  
      // Return the newly created record
      const [newRows] = await pool.execute(
        `
        SELECT *
        FROM Onboarding
        WHERE Convo = ?
        `,
        [userPhone]
      );
  
      return newRows[0];
    } catch (error) {
      console.error('Error in findOrCreateOnboarding:', error);
      throw new Error('Failed to find or create onboarding entry.');
    }
}

const closeOnboardingStatus = async (userPhone) => {
    try {
      const [result] = await pool.execute(
        `
        UPDATE Onboarding
        SET Status = 'Closed'
        WHERE Convo = ?
        `,
        [userPhone]
      );
  
      if (result.affectedRows === 0) {
        return { success: false, message: 'No onboarding entry found to update.' };
      }
  
      return { success: true, message: 'Onboarding status updated successfully.' };
    } catch (error) {
      console.error('Error updating onboarding status:', error);
      throw new Error('Failed to update onboarding status.');
    }
}

const getUserDoc = async (documentId) => {
    try {
      // Fetch the document from the database using the document ID
      const [rows] = await pool.execute(
        `SELECT Document FROM Documents WHERE ID = ?`,
        [documentId] // Assuming DocumentID is the primary key or identifier
      );
  
      if (rows.length === 0) {
        throw new Error('Document not found.');
      }
  
      // Return the BLOB as a Buffer
      return rows[0].Document;
    } catch (error) {
      console.error("Error fetching document:", error);
      throw new Error("Failed to fetch document.");
    }
}

const saveUserDoc = async (userNumber, fileData, doctype, documentName, mimeType) => {
    try {
      if (!documentName) {
        documentName = mimeType.split('/')[0]
      }
      // Insert the file data into the Documents table
      const [result] = await pool.execute(
        `
        INSERT INTO Documents (Convo, Document, Type, Status, DocumentName, MimeType)
        VALUES (?, ?, ?, ?, ?, ?)
        `,
        [userNumber, fileData, doctype, DOCUMENT_STATUS.ANALIZANDO, documentName, mimeType] // userNumber links the document to the convo, and fileData is the binary data
      );
  
      return result.insertId // Return true if the insertion was successful
    } catch (error) {
      console.error("Error saving user ID:", error);
      throw new Error("Failed to save document.");
    }
}

module.exports = {
    findOrCreateOnboarding,
    closeOnboardingStatus,
    getUserDoc,
    saveUserDoc
}
