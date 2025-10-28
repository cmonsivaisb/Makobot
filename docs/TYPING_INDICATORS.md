# Typing Indicators para WhatsApp Business API

## ¿Qué son los Typing Indicators?

Los typing indicators son una característica de WhatsApp Business API que permite mostrar al usuario que el bot está "escribiendo" una respuesta. Esto mejora la experiencia del usuario al indicar que su mensaje fue recibido y que se está preparando una respuesta.

## Características importantes:

- **Duración**: Los typing indicators se autodisuelven después de 25 segundos o cuando envías una respuesta (lo que ocurra primero)
- **Propósito**: Solo deben usarse cuando realmente vas a responder al usuario
- **Requisito**: Necesitas el `message_id` del mensaje recibido del usuario

## Implementación en el proyecto

### 1. Funciones disponibles

#### `sendTypingIndicator(phonNumId, toUserNumber, messageId)`
- **Ubicación**: `src/utils/whatsappEndpoints.js`
- **Parámetros**:
  - `phonNumId`: ID del número de teléfono de WhatsApp Business
  - `toUserNumber`: Número del usuario al que se enviará el indicador
  - `messageId`: ID del mensaje recibido del usuario
- **Uso**: Función base para enviar typing indicators

#### `sendTypingIndicatorWithDelay(phonNoId, userNumber, messageId, delayMs)`
- **Ubicación**: `src/helpers/messageFunctions.js`
- **Parámetros**:
  - `phonNoId`: ID del número de teléfono de WhatsApp Business
  - `userNumber`: Número del usuario
  - `messageId`: ID del mensaje recibido
  - `delayMs`: Delay opcional antes de enviar el indicador (default: 1000ms)
- **Uso**: Función helper con manejo de errores y delay opcional

### 2. Obtener el message_id

El `message_id` se extrae automáticamente en la función `extractUserMessage()`:

```javascript
const { msgType, userMessage, phonNoId, userNumber, fromName, timestamp, messageId } = extractUserMessage(bodyParam);
```

### 3. Ejemplos de uso

#### Ejemplo básico:
```javascript
// En cualquier handler de servicio
await sendTypingIndicatorWithDelay(phonNoId, userNumber, messageId, 500);

// Luego procesar la respuesta (IA, base de datos, etc.)
const response = await getSaptivaAIResponse(context, userMessage, userNumber);

// Enviar la respuesta
await sendWhatsMessage(phonNoId, textPlainMessage({ 
    toInput: userNumber, 
    message: response 
}));
```

#### Ejemplo con procesamiento pesado:
```javascript
case "cotizacion": {
    // Mostrar typing indicator inmediatamente
    await sendTypingIndicatorWithDelay(phonNoId, userNumber, messageId);
    
    // Procesamiento que toma tiempo
    const cotizacionData = await processComplexCotizacion(userMessage);
    const aiResponse = await getSaptivaAIResponse(context, userMessage, userNumber);
    
    // Responder (esto automáticamente cancela el typing indicator)
    await sendWhatsMessage(phonNoId, textPlainMessage({
        toInput: userNumber,
        message: aiResponse
    }));
    break;
}
```

### 4. Mejores prácticas

1. **Envía el typing indicator antes de operaciones pesadas**:
   - Llamadas a API de IA
   - Consultas complejas a base de datos
   - Procesamiento de documentos

2. **No uses typing indicators para respuestas inmediatas**:
   - Mensajes de error simples
   - Respuestas pre-definidas
   - Validaciones básicas

3. **Manejo de errores**:
   - Los typing indicators no deben interrumpir el flujo principal
   - Si falla el envío del typing indicator, continúa con la respuesta normal

4. **Timing recomendado**:
   - Usa delays de 500-1000ms para dar tiempo a que el indicador aparezca
   - Para operaciones que tardan >3 segundos, considera usar typing indicators

### 5. Implementación en servicios existentes

Los typing indicators ya están implementados en:
- ✅ `src/services/main/index.js` - Flujo "nuevo_chat" y todas las interacciones de usuario
- ✅ `src/services/Cotizacion/index.js` - Antes de llamadas a IA en cotizaciones
- ✅ `src/services/Buro/PFAE/index.js` - Proceso de buro para Personas Físicas con Actividad Empresarial
- ✅ `src/services/Buro/PM/index.js` - Proceso de buro para Personas Morales
- ✅ `src/services/Buro/PM/pm_shareholder.js` - Proceso de accionistas (4 llamadas a IA)
- ✅ `src/services/Onboarding/index.js` - Confirmación de onboarding
- ✅ Todas las funciones principales (`handleCotizar`, `handleBuro`, `handleBuroPM`, `handleBuroShareholder`, `handleOnboardingConfirmation`, `handleOnboarding`)

Pendientes de implementar (opcional):
- ⏳ `src/services/Buro/PM/contact_shareholder.js` - Sistema complejo de contacto de accionistas

### 6. Estructura del mensaje según la documentación oficial

```javascript
{
  "messaging_product": "whatsapp",
  "recipient_type": "individual", 
  "to": "PHONE_NUMBER",
  "status": "read",
  "message_id": "MESSAGE_ID_FROM_USER",
  "typing_indicator": {
    "type": "text"
  }
}
```

### 7. Notas técnicas

- **API Version**: Compatible con WhatsApp Cloud API v13.0+
- **Rate Limits**: Los typing indicators están sujetos a los mismos rate limits que los mensajes normales
- **Error Handling**: Si falla el envío del typing indicator, se registra en console.error pero no se lanza excepción

## Referencias

- [Documentación oficial de WhatsApp](https://developers.facebook.com/docs/whatsapp/cloud-api/typing-indicators)
- [Función typingIndicatorMessage](./src/helpers/messagesFormats.js) - Formato alternativo para typing indicators
