
const pool = require("../configs/db");
const { DOCUMENT_STATUS } = require("./documentsUtils");
const { getDocumentRequirements } = require("./documentsUtils");
const checkRejectedDocuments = async (userPhone) => {
    try {
        const [rows] = await pool.query(
            "SELECT regimen FROM Convos WHERE Status = ? AND userPhone = ?",
            ["onboarding", userPhone]
        );

        if (rows.length === 0) {
            console.log(`Usuario no encontrado: ${userPhone}.`);
            return [];
        }

        // Obtener los documentos existentes del usuario
        const [userDocuments] = await pool.query(
            "SELECT Type, Comment FROM Documents WHERE Convo = ? AND Status = ? AND Accepted = ?",
            [userPhone, DOCUMENT_STATUS.RECHAZADO, false]
        );
        console.log("userDocuments:", userDocuments);
        if (userDocuments.length === 0) {
            console.log(`No se encontraron documentos para el usuario: ${userPhone}.`);
            return { rejectedDocs: false };
        }

        // const rejectedDocs = userDocuments.map((doc) => doc.Type);
        // const comments = userDocuments.map((doc) => doc.Comment);
        const userRegimen = rows[0].regimen;
        const { docMessage } = getDocumentRequirements(userRegimen);

        let checklistMessage = "Por favor, revisa los comentarios y vuelve a enviar los siguientes documentos:\n\n";
        userDocuments.forEach(doc => {
            checklistMessage += `- ${docMessage[doc.Type]}: ${doc.Comment}\n`;
        });

        return { rejectedDocs: true, checklistMessage };

    } catch (error) {
        console.error("Error al validar documentos rechazados:", error);
        throw error;
    }
};

module.exports = {
    checkRejectedDocuments,
}