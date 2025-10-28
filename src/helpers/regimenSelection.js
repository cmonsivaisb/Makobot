const { getSaptivaAIResponse } = require('../utils/saptiva_api');
const { textPlainMessage, buttonMessage, listMessage } = require('./messagesFormats');
const { sendWhatsMessage } = require('../utils/whatsappEndpoints');
const { updateUserRegimen } = require('../controllers/cotizacion.controller');
const { handleBuro, handleBuroPM } = require('../services/Buro/index');
const { MESSAGES } = require("../services/Cotizacion/messages");

// Función para manejar la selección de régimen cuando no existe
async function handleRegimenSelection(userMessage, userNumber, phonNoId) {
    // Context para detectar si el usuario está respondiendo sobre su régimen
    const regimenContext = `
    El usuario necesita especificar su régimen fiscal para continuar con el proceso de precalificación.
    
    Si el usuario menciona que es:
    - Persona física
    - Trabajador independiente
    - Freelancer
    - Honorarios
    - PF (respuesta corta)

    Responde con:
    {
        "regimen": "PF",
        "message": "Perfecto, procederemos con la evaluación para persona física."
    }

    Si el usuario menciona que es:
    - Persona física con actividad empresarial
    - PFAE
    - PFAE (respuesta corta)
    
    Responde con:
    {
        "regimen": "PFAE",
        "message": "Perfecto, procederemos con la evaluación para persona física con actividad empresarial."
    }
    
    Si el usuario menciona que es:
    - Empresa
    - Persona moral
    - Sociedad
    - PM (respuesta corta)
    - Compañía
    
    Responde con:
    {
        "regimen": "PM", 
        "message": "Entendido, procederemos con la evaluación para persona moral."
    }
    
    Si no está claro, pregunta amablemente qué tipo de régimen tiene.
    `;
    
    try {
        const assistantResponse = await getSaptivaAIResponse(regimenContext, userMessage, userNumber, true);
        const match = assistantResponse.match(/\{[\s\S]*\}/);
        
        if (match) {
            const parsedResponse = JSON.parse(match[0]);
            
            if (parsedResponse.regimen) {
                // Guardar el régimen en la base de datos
                await updateUserRegimen(userNumber, parsedResponse.regimen);
                
                // Continuar con el flujo de buro apropiado
                if (parsedResponse.regimen === "PFAE" || parsedResponse.regimen === "PF") {
                    await handleBuro(userMessage, userNumber, phonNoId, { message: parsedResponse.message });
                } else if (parsedResponse.regimen === "PM") {
                    await handleBuroPM(userMessage, userNumber, phonNoId, { message: parsedResponse.message });
                }
                return;
            }
        }

        await sendWhatsMessage(
            phonNoId,
            listMessage({
                toInput: userNumber,
                sections: MESSAGES.regimen_type_buttons,
                bodyText: "Por favor, selecciona el régimen fiscal al que perteneces.",
                headerText: "Régimen Fiscal",
                footerText: "Elige una opción para continuar."
            })
        );
        
    } catch (error) {
        console.error('Error en handleRegimenSelection:', error);
        
        // Fallback
         await sendWhatsMessage(
            phonNoId,
            listMessage({
                toInput: userNumber,
                sections: MESSAGES.regimen_type_buttons,
                bodyText: "Por favor, selecciona el régimen fiscal al que perteneces.",
                headerText: "Régimen Fiscal",
                footerText: "Elige una opción para continuar."
            })
        );
    }
}

module.exports = {
    handleRegimenSelection
};
