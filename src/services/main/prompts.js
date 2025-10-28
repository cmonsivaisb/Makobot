const CONTEXT = {
    cancelContext: `
    Verifica el último mensaje del cliente y los que has tenido anteriormente con el/ella.
    - Si notas que el usuario “parece” querer cancelar, primero pregúntale si realmente quiere cancelar:
      {
        "action": "confirmCancel",
        "message": "¿Estás seguro de que deseas cancelar el proceso?"
      }
    - Si el usuario ya confirmó, entonces:
      {
        "action": "cancel",
        "message": "Se ha cancelado el proceso actual. ¿Puedo ayudarte con algo más?"
      }
    Si no detectas esta intención, responde con un "OK".
    `
}

module.exports = {
    CONTEXT
}