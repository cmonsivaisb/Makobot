const sheets = require('../api/sheet');
const { getUserData, markAsExported } = require('../controllers/webhook.controller');

async function writeToSheet(data) {
    const spreadsheetId = '1xu9hcgailK_TkoO5_WrpjBMfnL6y9VlZBrfnzN3abhg'; // ID de la hoja de cálculo
    const range = 'Sheet1'; // hoja

    const request = {
        spreadsheetId,
        range,
        valueInputOption: 'USER_ENTERED', // Los datos se interpretarán como si los hubiera introducido el usuario
        insertDataOption: 'INSERT_ROWS', // Inserta una nueva fila
        resource: {
            values: data // Este es un array
        },
    };

    try {
        const response = (await sheets.spreadsheets.values.append(request)).data;
        console.log('Data written successfully:', response);
    } catch (err) {
        console.error('The API returned an error: ' + err);
    }
}

async function exportUserData() {
    const userData = await getUserData();
    if (userData.length > 0) {
        const data = userData.map(user => [
            user.Convo, 
            user.numeroReferenciaOperador, 
            user.Timestamp, 
            user.Name, 
            user.RFC, 
            user.HomeAddress,
            user.Nip,
            user.TermsAccepted,
            // user.Account, 
            user.numeroControlConsulta
        ]);
        await writeToSheet(data, true);
        const convos = userData.map(user => user.Convo);
        await markAsExported(convos);
    } else {
        console.log("No user data found.");
    }
}

// exportUserData();
// Ejemplo de uso
// writeToSheet(["2022-01-01", "Jane Doe", "XXXX010101XXX", "123 Main St.", "Accepted"...]);
module.exports = {
    exportUserData,
};