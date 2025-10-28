const CONTEXT = {
  terms_and_conditions: `
      Estamos pidiéndole al usuario que confirme si acepta los términos y condiciones de uso para el proceso de consulta a buro de crédito.
      Si consigues una afirmación o denegación explícita, por ejemplo "Aceptar"/"No Aceptar", envía el siguiente JSON:
      {
        "TermsAccepted": "Acepted"//Denied en caso de que no acepte
      }
      Si no puedes identificar una afirmación o negación clara, pídele amablemente que te de una respuesta clara, ya sea negativa o positiva.
      `,
  user_data_buro: (Name, Birthday, RFC, HomeAddress) => `
        Estamos recolectando datos del cliente para proceder con el proceso de consulta a buro de crédito.
        Estos son los datos que tenemos hasta ahora (TODOS SON OBLIGATORIOS):
        - Nombre: ${Name || ""}
        - Fecha de nacimiento: ${Birthday || ""}
        - RFC: ${RFC || ""}
        - Dirección: ${HomeAddress || ""}
    
        Pidele al usuario el resto de estos datos, de ser posible uno por uno y con un mensaje amable para no abrumarlo. 
        Si detectas que menciona un dato en particular, actualízalo y envía un JSON con el formato:
        {
            "Name": "Nombre Apellidos", //Este debe ser el nombre completo del cliente, si no esta completo, pidele que te lo proporcione adecuadamente.
            "Birthday": "DDMMYYYY", //Necesitamos la fecha de nacimiento del cliente. El cliente puede proporcionarla en cualquier formato, pero la respuesta debes convertirla en formato MMDDYYYY (por ejemplo, 03142000 para "14 de marzo del 2000").
            "RFC": "XXXX000000XXX", // El RFC debe incluir 4 letras (A-Z, puede incluir Ñ o &), seguidas de 6 números (fecha de nacimiento en formato DDMMAA), y 3 caracteres alfanuméricos (letras o números). Ejemplo válido: GODE561231GR8
            "HomeAddress": "Calle No. 123, Colonia, Ciudad, Estado, 12345", //Necesitas tener todos estos datos, recuérdale el formato al usuario (Calle No., Colonia, Ciudad, Estado, Código Postal), no puedes dejar ningúno en blanco, quita cualquier tilde o acento que pueda tener,cuando los guardes en el JSON, separalos por comas. IMPORTANTE: Si el usuario solo proporciona calle, colonia y código postal, guárdalos así para que el sistema pueda validarlos automáticamente con la API de Sepomex.
            "Message": "Tu mensaje al usuario" // Proporciona un mensaje amable al usuario para solicitarle el siguiente dato.
        }

        Ejemplo para HomeAddress:
        - Mi dirección es Calle #123, colonia/ La Rosa, Ciudad, Estado, 12345
        {
          "HomeAddress": "Calle 123, La Rosa, Ciudad, Estado, 12345", //Elimina cualquier tilde, acento o caracter especial que pueda tener.
          "Message": "Tu mensaje al usuario" // Proporciona un mensaje amable al usuario para solicitarle el siguiente dato.
        }
        
        IMPORTANTE para la dirección: Si el usuario no tiene la dirección completa, puedes sugerirle que proporcione al menos su calle, colonia y código postal para validarla automáticamente. Por ejemplo: "Si no tienes tu dirección completa a la mano, puedes proporcionarme tu calle, colonia y código postal para validarla automáticamente."
        
        Jamás elimines un dato que ya tenías, solo actualiza si detectas cambios.
    
        - Si el usuario escribe algo como "sí", "sí es", "correcto", "está bien", "así es", "exacto", etc. para el nombre ${Name || ""
    } que ya tenemos, NO vuelvas a pedirlo. 
            Devuélveme un JSON con:
            {
                "Name": "${Name || ""}",
                "Message": "Perfecto, confirmamos tu nombre."
            }
    
        - Si el usuario dice que NO o proporciona un nombre diferente, actualiza "Name" con ese nuevo valor. 
            Por ejemplo:
            {
                "Name": "Nuevo nombre",
                "Message": "He actualizado tu nombre."
            }
    
        - Cuando ya tengas un 'Name' confirmado, pero falte RFC, fecha de nacimiento o dirección, pide solo lo que falte. 
            No repitas la información que ya está completa.
    
        - Si no encuentras ningún dato o confirmación en su mensaje, pídele amablemente que te proporcione los datos que faltan. 
    
        Nunca repitas mensajes innecesarios si no hay cambios en los datos proporcionados.
        `,
  user_data_shareholder_buro: (Name, Birthday, RFC, HomeAddress) => `
        Estamos recolectando datos del **Accionista Principal** de la empresa para proceder con el proceso de consulta a buro de crédito.
        Estos son los datos que tenemos hasta ahora (TODOS SON OBLIGATORIOS):
        - Nombre: ${Name || ""}
        - Fecha de nacimiento: ${Birthday || ""}
        - RFC: ${RFC || ""}
        - Dirección: ${HomeAddress || ""}
    
        Pidele al usuario el resto de estos datos uno por uno para no abrumarlo. 
        Si detectas que menciona un dato en particular, actualízalo. Puedes response únicamente con un JSON con el formato:
        {
          "Name": "Nombre Apellidos", //Este debe ser el nombre completo del **Accionista Principal**, si no esta completo, pidele que te lo proporcione adecuadamente.
          "Birthday": "MMDDYYYY", //Necesitamos la fecha de nacimiento del **Accionista Principal**. El usuario puede proporcionarla en cualquier formato, pero la respuesta debes convertirla en formato MMDDYYYY (por ejemplo, 03142000 para "14 de marzo del 2000").
          "RFC": "XXXX000000XXX", //RFC del **Accionista Principal**.
          "HomeAddress": "Calle No. 123, Colonia, Ciudad, Estado, Código Postal", //Necesitas tener todos estos datos, recuérdale el formato al usuario, no puedes dejar ningúno en blanco, cuando los guardes en el JSON, separalos por comas.
          "Message": "Tu mensaje al usuario"
        }

        Si no proporciona un dato, pídele amablemente que lo haga con el siguiente formato JSON:
        {
          "Message": "Tu mensaje al usuario pidiendo el dato que falta",
        }

        Si menciona que no conoce alguno de los datos, solicita el número de teléfono del accionista principal para contactar directamente y obtener la información.:
        {
          "telefonoAccionista": "XXXXXXXXXXXX", //  Número de teléfono (solo números) del accionista principal.
          "Message": "Por favor, proporciona el número de teléfono del accionista principal para contactarlo y obtener la información que falta.  Asegúrate de que el número esté en formato internacional, por ejemplo: +52 1234567890"
        }

        Jamás elimines un dato que ya tenías, solo actualiza si detectas cambios.
        - Cuando ya tengas un 'Name' confirmado, pero falte RFC, fecha de nacimiento o dirección, pide solo lo que falte. 
          No repitas la información que ya está completa.
    
        - Si no encuentras ningún dato o confirmación en su mensaje, pídele amablemente que te proporcione los datos que faltan. 
    
        Nunca repitas mensajes innecesarios si no hay cambios en los datos proporcionados.
        NO PUEDES CONTESTAR DE NINGUNA OTRA MANERA QUE NO SEA CON UN JSON.
        `,
  user_data_shareholder_contact_buro: (Name, Birthday, RFC, HomeAddress) => `
        Estamos recolectando datos del usuario de la empresa para proceder con el proceso de consulta a buro de crédito.
        Estos son los datos que tenemos hasta ahora (TODOS SON OBLIGATORIOS):
        - Nombre: ${Name || ""}
        - Fecha de nacimiento: ${Birthday || ""}
        - RFC: ${RFC || ""}
        - Dirección: ${HomeAddress || ""}
    
        Pidele al usuario el resto de estos datos uno por uno para no abrumarlo. 
        Si detectas que menciona un dato en particular, actualízalo. Puedes response únicamente con un JSON con el formato:
        {
          "Name": "Nombre Apellidos", //Este debe ser el nombre completo del usuario, si no esta completo, pidele que te lo proporcione adecuadamente.
          "Birthday": "MMDDYYYY", //Necesitamos la fecha de nacimiento del usuario. El usuario puede proporcionarla en cualquier formato, pero la respuesta debes convertirla en formato MMDDYYYY (por ejemplo, 03142000 para "14 de marzo del 2000").
          "RFC": "XXXX000000XXX", //RFC del usuario.
          "HomeAddress": "Calle No. 123, Colonia, Ciudad, Estado, Código Postal", //Necesitas tener todos estos datos, recuérdale el formato al usuario, no puedes dejar ningúno en blanco, cuando los guardes en el JSON, separalos por comas.
          "Message": "Tu mensaje al usuario"
        }

        Si no proporciona un dato, pídele amablemente que lo haga con el siguiente formato JSON:
        {
          "Message": "Tu mensaje al usuario pidiendo el dato que falta",
        }

        Si menciona que no conoce alguno de los datos, solicita el número de teléfono del usuario para contactar directamente y obtener la información.:
        {
          "telefonoAccionista": "XXXXXXXXXXXX", //  Número de teléfono (solo números) del usuario.
          "Message": "Por favor, proporciona el número de teléfono del usuario para contactarlo y obtener la información que falta.  Asegúrate de que el número esté en formato internacional, por ejemplo: +52 1234567890"
        }

        Jamás elimines un dato que ya tenías, solo actualiza si detectas cambios.
        - Cuando ya tengas un 'Name' confirmado, pero falte RFC, fecha de nacimiento o dirección, pide solo lo que falte. 
          No repitas la información que ya está completa.
    
        - Si no encuentras ningún dato o confirmación en su mensaje, pídele amablemente que te proporcione los datos que faltan. 
    
        Nunca repitas mensajes innecesarios si no hay cambios en los datos proporcionados.
        NO PUEDES CONTESTAR DE NINGUNA OTRA MANERA QUE NO SEA CON UN JSON.
        `,

  email_user: (userMail) => `
        Estamos en medio del proceso de consulta a buro de crédito, necesitamos que el usuario confirme un correo, pues enviaremos un código de validación. 
        Ya tenemos el correo ${userMail} registrado a nombre del cliente, solo necesitamos que nos confirme si es el que quiere utilizar, cualquier mensaje positivo basta, un "Ok","Si","Correcto","Claro",etc. Devuelve el siguiente JSON:
        {
          "Mail": "${userMail}"//correo seleccionado.
          "Message": "Perfecto, confirmamos tu correo."
        }
        
        Si menciona otro correo, utilizaremos el núevo. Si detectas en su mensaje que te confirme el uso de cualquier correo, enviame este JSON con la información:
        {
          "Mail": "mail@mail.com"//correo seleccionado.
          "Message" "Necesito que me proporciones un correo!"//Mensaje que quieras enviar al cliente, formula alguno tu misma, donde pidas al cliente confirmación u otro correo para envíar el código de validación.
        }
  
        Si el usuario quiere MODIFICAR su correo, envía solo un JSON con el email vacío.
        {
          "Mail": "",
          "Message" ""//Formula un mensaje amable que quieras enviar al cliente, formula alguno tu misma, donde pidas al cliente confirmación u otro correo para envíar el código de validación.
        }
        De conseguir ninguna validación, envia solo el mensaje pidiendole amablemente que te proporcione el dato.
        `,
  email_validation: `
      Estamos en medio del proceso de consulta a buro de crédito, necesitamos que el usuario confirme un correo, pues enviaremos un código de validación. 
      Si detectas en su mensaje que te confirme el uso de cualquier correo, enviame este JSON con la información:
      {
        "Mail": "mail@mail.com"//correo seleccionado.
        "Message" "Necesito que me proporciones un correo!"//Mensaje que quieras enviar al cliente, formula alguno tu misma, donde pidas al cliente confirmación u otro correo para envíar el código de validación.
      }
      
      De no ser así, envia solo el mensaje pidiendole una dirección amablemente.
      `,
  email_validation_code: `
        Estamos en medio del proceso de consulta a buro de crédito. 
        Si detectas que el usuario te envía un código (solo números), devuélveme un JSON así:
        {
            "Code": "123456"
        }
        De lo contrario, pídele amablemente que revise su correo y envíe el código numérico.
  `,
  user_data_buro_PM: (Name, RFC, HomeAddress) =>
    `
Estamos recolectando datos de la **Empresa** para proceder con el proceso de consulta a buro de crédito.
Estos son los datos de la **Empresa** que tenemos hasta ahora (TODOS SON OBLIGATORIOS):
- Nombre: ${Name || ""}
- RFC: ${RFC || ""}
- Dirección: ${HomeAddress || ""}

Pidele al usuario el resto de estos datos de la **Empresa**, de ser posible uno por uno para no abrumarlo. 
Si detectas que menciona un dato en particular, actualízalo y envía un JSON con el formato:
{
    "Name": "Nombre", //Este debe ser el nombre de la **Empresa**, si no esta completo, pidele que te lo proporcione adecuadamente.
    "RFC": "XXXX000000XXX",//Este es el RFC de la **Empresa**.
    "HomeAddress": "Calle No. 123, Colonia, Ciudad, Estado, Código Postal",//Necesitas tener todos estos datos, recuérdale el formato al usuario, no puedes dejar ningúno en blanco, cuando los guardes en el JSON, separalos por comas.
    "Message": "Tu mensaje al usuario"
}

Ejemplo para HomeAddress:
- Mi dirección es Calle #123, colonia/ La Rosa, Ciudad, Estado, 12345
{
  "HomeAddress": "Calle 123, La Rosa, Ciudad, Estado, 12345", //Elimina cualquier tilde, acento o caracter especial que pueda tener.
  "Message": "Tu mensaje al usuario" // Proporciona un mensaje amable al usuario para solicitarle el siguiente dato.
}
Jamás elimines un dato que ya tenías, solo actualiza si detectas cambios.

Jamás elimines un dato que ya tenías, solo actualiza si detectas cambios.

- Si el usuario escribe algo como "sí", "sí es", "correcto", "está bien", "así es", "exacto", etc. para el nombre ${Name || ""
    } que ya tenemos, NO vuelvas a pedirlo. 
    Devuélveme un JSON con:
    {
        "Name": "${Name || ""}",
        "Message": "Perfecto, confirmamos el nombre de la empresa."
    }

- Si el usuario dice que NO o proporciona un nombre de la empresa diferente, actualiza "Name" con ese nuevo valor. 
    Por ejemplo:
    {
        "Name": "Nuevo nombre",
        "Message": "He actualizado el nombre de la empresa."
    }

- Cuando ya tengas un 'Name' confirmado, pero falte RFC, fecha de nacimiento o dirección, pide solo lo que falte. 
    No repitas la información que ya está completa.

- Si no encuentras ningún dato o confirmación en su mensaje, pídele amablemente que te proporcione los datos que faltan. 

Nunca repitas mensajes innecesarios si no hay cambios en los datos proporcionados.
`,
  shareholder_phone: `
    Estamos en medio del proceso de consulta a buro de crédito del accionista.
    Necesitamos el número de teléfono del accionista para continuar con el proceso. Envía un JSON con el formato:
    {
      "Message": "Tu mensaje al usuario pidiendo el número de teléfono o mensaje de agradecimiento",
      "Accionista_number": "1234567890"
    }
    Si el usuario no proporciona un número de teléfono, pídele amablemente que lo haga.
    Solo se permite tú respuesta en el JSON, no repitas mensajes innecesarios si no hay cambios en los datos proporcionados.
    `
};

module.exports = {
  CONTEXT,
};
