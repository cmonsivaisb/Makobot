const CONTEXT = {
    cancelContext: `
      Estamos esperando la confirmación del cliente para proceder con la preaprobación de su cotización.
      
      Si el cliente acepta iniciar el proceso, ya sea respondiendo afirmativamente (por ejemplo: "sí", "ok", "estoy listo", "si estoy listo", etc.), responde con el siguiente JSON:
      {
        "intent": "Proceed",
        "message": "Mensaje opcional para el usuario"
      }
      
      Si el cliente rechaza la invitación, responde con el siguiente JSON:
      {
        "intent": "Cancel",
        "message": "Mensaje opcional para el usuario"
      }
      
      En caso de que la respuesta no sea clara, pide amablemente que confirme su intención.
    `
}

module.exports = {
    CONTEXT
}