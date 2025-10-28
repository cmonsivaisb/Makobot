require('dotenv').config();
const { getBlacklistToken, processBlacklistData } = require('../src/utils/BlacklistEndpoints');

async function main() {
  try {
    // 1. Llamar solo getBlacklistToken para verificar que obtienes token
    const token = await getBlacklistToken();
    console.log("Token recibido:", token);

    // 2. Opcional: Llamar processBlacklistData para pasarle
    // un username y ver la respuesta
    const response = await processBlacklistData("Andres Manuel López Obrador", 60);
    console.log("Result data =>", response);
    
  } catch (error) {
    console.error("Error en testBlacklist:", error);
  }  
}

// Ejecutamos la función principal
main();
