const pool = require('../configs/db');

async function findOrCreateContactShareholder(userPhone, accionistaNumber) {
    try {
        // Check if a record exists
        const [rows] = await pool.execute(
            `
            SELECT *
            FROM contact_shareholders
            WHERE convo = ? AND accionista_number = ?
            `,
            [userPhone, accionistaNumber]
        );

        if (rows.length > 0) {
            // Return the existing record
            return rows[0];
        }

        // Create a new record if none exists
        await pool.execute(
            `
            INSERT INTO contact_shareholders (convo, accionista_number)
            VALUES (?, ?)
            `,
            [userPhone, accionistaNumber]
        );

        // Return the newly created record
        const [newRows] = await pool.execute(
            `
            SELECT *
            FROM contact_shareholders
            WHERE convo = ? AND accionista_number = ?
            `,
            [userPhone, accionistaNumber]
        );

        return newRows[0];
    } catch (error) {
        console.error("Error finding or creating contact shareholder:", error);
        throw new Error("Failed to find or create contact shareholder.");
    }
}

async function updateContactShareholder(userPhone, accionista_number, updatedData) {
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

        filteredData.lastupdate = new Date();

        // Update the record in the database
        const setClause = Object.keys(filteredData)
            .map((key) => `${key} = ?`)
            .join(", ");
        const values = Object.values(filteredData);

        await pool.execute(
            `
            UPDATE contact_shareholders
            SET ${setClause}
            WHERE convo = ? AND accionista_number = ?
            `,
            [...values, userPhone, accionista_number]
        );

        return true;
    } catch (error) {
        console.error("Error updating contact shareholder:", error);
        throw new Error("Failed to update contact shareholder.");
    }
}

async function updateContactShareholderStatus(userPhone, accionista_number, status) {
    try {
        await pool.execute(
            `
            UPDATE contact_shareholders
            SET status = ?
            WHERE convo = ? AND accionista_number = ?
            `,
            [status, userPhone, accionista_number]
        );
        return true;
    } catch (error) {
        console.error("Error updating contact shareholder status:", error);
        throw new Error("Failed to update contact shareholder status.");
    }
}

async function isContactShareholderConfirmed(userPhone, accionista_number) {
    if (!userPhone || !accionista_number) {
        throw new Error("User phone or accionista number not provided.");
    }
    try {
        const [rows] = await pool.execute(
            `
            SELECT confirmation
            FROM contact_shareholders
            WHERE convo = ? AND accionista_number = ?
            `,
            [userPhone, accionista_number]
        );

        return rows.length > 0 ? rows[0].confirmation : null;
    } catch (error) {
        console.error("Error checking if contact shareholder is confirmed:", error);
        throw new Error("Failed to check contact shareholder confirmation.");
    }
}

async function cleanBuroShareholderData(userPhone, accionista_number) {
    try {
        await pool.execute(
            `
            UPDATE shareholders
            SET 
                Birthday = NULL,
                RFC = NULL,
                HomeAddress = NULL,
                MailValidated = NULL,
                TermsAccepted = NULL,
                Name = NULL,
                Mail = NULL
            WHERE Convo = ? AND Accionista_number = ?
            `,
            [userPhone, accionista_number]
        );
        return true;
    } catch (error) {
        console.error("Error cleaning contact shareholder data:", error);
        throw new Error("Failed to clean contact shareholder data.");
    }
}

async function getUserNumber(accionista_number) {
    try {
        const [rows] = await pool.execute(
            `
            SELECT convo
            FROM contact_shareholders
            WHERE accionista_number = ?
            `,
            [accionista_number]
        );

        return rows.length > 0 ? rows[0].convo : null;
    } catch (error) {
        console.error("Error retrieving accionista number:", error);
        throw new Error("Failed to retrieve accionista number.");
    }
}

module.exports = {
    findOrCreateContactShareholder,
    updateContactShareholder,
    updateContactShareholderStatus,
    isContactShareholderConfirmed,
    cleanBuroShareholderData,
    getUserNumber
};