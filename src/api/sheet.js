const path = require('path');
const { google } = require('googleapis');
const { GoogleAuth } = require('google-auth-library');

// Cargar las credenciales de la cuenta de servicio
const credentialsPath = path.join(__dirname, '../utils/credentials.json');
const credentials = require(credentialsPath);

// credenciales para la autenticación
const authClient = new GoogleAuth({
    keyFile: credentialsPath, // La ruta al archivo de credenciales
    scopes: 'https://www.googleapis.com/auth/spreadsheets', // Esta es la URL para la API de Sheets
});

const sheets = google.sheets({ version: 'v4', auth: authClient });
module.exports = sheets;