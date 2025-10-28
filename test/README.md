# 🧪 Sistema de Pruebas para Backend Mako

Este directorio contiene un sistema completo de pruebas para validar los flujos de IA, cotización, blacklist y otros componentes del backend.

## 📦 Instalación de Dependencias

Las dependencias de testing ya están instaladas. Si necesitas reinstalarlas:

```bash
npm install --save-dev chai mocha sinon colors nyc
```

## 🚀 Comandos de Pruebas Disponibles

### Pruebas Unitarias con Mocha
```bash
# Ejecutar todas las pruebas unitarias
npm test

# Ejecutar pruebas en modo watch (se re-ejecutan al hacer cambios)
npm run test:watch

# Ejecutar pruebas con cobertura de código
npm run test:coverage
```

### Pruebas de IA Real (Recomendado para validación de flujos)
```bash
# Ejecutar todas las pruebas con IA real
npm run test:ai

# Probar mensaje específico con IA real
npm run test:ai-message "quiero cotizar" nuevo_chat
npm run test:ai-message "no lo sé" cotizacion
npm run test:ai-message "qué servicios ofrecen" nuevo_chat
```

### Pruebas Específicas de Componentes
```bash
# Probar integración con Blacklist/Q-Detect
node test/testBlacklist.js

# Probar generación de PDF de Blacklist
node test/testBacklistPDF.js
```

## 🎯 Tipos de Pruebas Disponibles

### 1. **Pruebas Unitarias** (`test/unit/cotizacion.test.js`)
Pruebas rápidas que verifican lógica específica sin llamadas externas.

**Casos incluidos:**
- ✅ Formateo de nombres de productos
- ✅ Manejo de valores "Por definir"
- ✅ Generación de contexto para IA
- ✅ Lógica de completitud de productos

**Ejemplo de ejecución:**
```bash
npm test
```

**Salida esperada:**
```
  Cotización Flow Tests
    Product Name Formatting
      ✓ should handle "Por definir" values correctly
    AI Response Context Generation  
      ✓ should generate correct context for incomplete product
      ✓ should generate correct context when marca and modelo are "Por definir"
    Product Completion Logic
      ✓ should consider product complete with price and "Por definir" marca/modelo

  4 passing (15ms)
```

### 2. **Pruebas de IA Real** (`test/unit/real-ai-test-runner.js`)
Pruebas que llaman a la IA real usando `getSaptivaAIResponse` con contextos de producción.

**Contextos disponibles:**
- `nuevo_chat` - Chat inicial del usuario
- `cotizacion` - Flujo de cotización
- `buro` - Consultas de historial crediticio  
- `onboarding` - Gestión de documentos

**Casos de prueba:**
- ✅ Detección de intención de cotización
- ✅ Detección de intención de precalificación
- ✅ Manejo de respuestas "no sé"
- ✅ Explicación de servicios MAKO
- ✅ Información de contacto
- ✅ Consultas de historial crediticio
- ✅ Gestión de documentación

**Ejemplo de uso:**
```bash
# Todas las pruebas
npm run test:ai

# Mensaje específico
npm run test:ai-message "quiero una laptop" nuevo_chat
```

### 3. **Pruebas de Blacklist** (`test/testBlacklist.js`)
Prueba la integración con el sistema Q-Detect para validación de blacklist.

**Funcionalidades probadas:**
- ✅ Obtención de token de autenticación
- ✅ Consulta de datos de blacklist
- ✅ Procesamiento de respuestas

**Ejecución:**
```bash
node test/testBlacklist.js
```

### 4. **Pruebas de PDF Blacklist** (`test/testBacklistPDF.js`)
Prueba la generación de PDFs para reportes de blacklist usando Puppeteer.

**Funcionalidades probadas:**
- ✅ Generación de PDF desde datos JSON
- ✅ Formato y estructura del reporte
- ✅ Manejo de datos de personas en blacklist

**Ejecución:**
```bash
node test/testBacklistPDF.js
```

### 5. **Pruebas standalone**
# 1. Ver instrucciones de uso
node test/unit/standalone-ai-test-runner.js

# 2. Ejecutar todas las pruebas comprehensivas 
node test/unit/standalone-ai-test-runner.js all

# 3. Probar mensaje específico
node test/unit/standalone-ai-test-runner.js test "mensaje aquí"

# Probar manejo de "no sé"
node test/unit/standalone-ai-test-runner.js test "no lo sé"

# Probar múltiples productos
node test/unit/standalone-ai-test-runner.js test "Asus VivoBook de 20 mil y Dell Inspiron de 25 mil"

# Probar producto específico
node test/unit/standalone-ai-test-runner.js test "MacBook Pro de 80000 pesos"

# Probar precio obligatorio
node test/unit/standalone-ai-test-runner.js test "ya terminé"

## 📋 Ejemplos de Uso Comunes

### Durante Desarrollo de Flujos de IA
```bash
# Hacer cambios en prompts.js
# Probar con IA real para validar comportamiento
npm run test:ai-message "no conozco la marca" cotizacion
```

### Validación de Nuevos Contextos
```bash
# Probar diferentes contextos con el mismo mensaje
npm run test:ai-message "ayuda" nuevo_chat
npm run test:ai-message "ayuda" cotizacion
npm run test:ai-message "ayuda" buro
```

### Debugging de Intenciones
```bash
# Verificar que la IA detecte correctamente las intenciones
npm run test:ai-message "quiero cotizar una laptop" nuevo_chat
npm run test:ai-message "necesito mi historial crediticio" nuevo_chat
```

### Antes de Deploy
```bash
# Ejecutar todas las pruebas unitarias con cobertura
npm run test:coverage

# Validar flujos críticos con IA real
npm run test:ai
```

## 🛠️ Estructura de Archivos

```
test/
├── README.md                           # Este archivo
├── testBlacklist.js                    # Pruebas de integración Q-Detect
├── testBacklistPDF.js                  # Pruebas de generación PDF
└── unit/
    ├── cotizacion.test.js              # Pruebas unitarias (Mocha/Chai)
    ├── real-ai-test-runner.js          # Pruebas con IA real (principal)
    ├── real-ai-test-runner-simplified.js # Versión simplificada
    └── standalone-ai-test-runner.js    # Versión independiente
```

## 📊 Interpretación de Resultados

### Pruebas de IA Real - Ejemplo de Salida
```bash
🎯 Probando mensaje: "quiero cotizar" con contexto "nuevo_chat"

🤖 Llamando IA con contexto: "nuevo_chat"
📝 Mensaje: "quiero cotizar"
📤 Respuesta IA: {...}

🔍 Análisis de la Respuesta Real:

✅ Aspectos Correctos:
   ✅ Respuesta en formato objeto válido
   ✅ IA detectó correctamente intención de cotización

🎉 ¡La IA respondió correctamente!
📊 Contexto usado: nuevo_chat
```

### Pruebas Unitarias - Ejemplo de Salida
```bash
  Cotización Flow Tests
    Product Name Formatting
      ✓ should handle "Por definir" values correctly (2ms)
      ✓ should format product names properly (1ms)
    
  2 passing (15ms)
```

## 🎨 Ventajas del Sistema Actual

1. **🤖 IA Real**: Pruebas con la IA real para validar comportamiento exacto
2. **🚀 Rapidez**: Pruebas unitarias ejecutan en milisegundos
3. **🎯 Precisión**: Cada componente tiene pruebas específicas
4. **� Validación**: Fácil probar cambios en prompts y lógica
5. **📊 Cobertura**: Incluye desde lógica hasta integración con APIs
6. **🛠️ Flexibilidad**: Múltiples runners para diferentes necesidades

## 🚨 Casos de Uso Importantes

### Validar Cambios en Prompts
```bash
# Después de modificar prompts.js
npm run test:ai-message "no sé la marca" cotizacion
```

### Probar Nuevos Contextos de IA
```bash
# Crear un nuevo contexto y probarlo
npm run test:ai-message "mensaje de prueba" nuevo_contexto
```

### Verificar Integración Blacklist
```bash
# Antes de deploy, verificar que Q-Detect funcione
node test/testBlacklist.js
```

### Debug de Formateo de PDFs
```bash
# Verificar generación de reportes
node test/testBacklistPDF.js
```

## ⚠️ Consideraciones Importantes

- **Créditos de API**: Las pruebas de IA real consumen créditos de Saptiva
- **Variables de Entorno**: Asegúrate de que `.env` esté configurado correctamente
- **Base de Datos**: Los tests de IA necesitan conexión a la BD para historial de mensajes
- **Timeouts**: Las pruebas de IA pueden tardar varios segundos por request

## 🎯 Próximos Pasos

Para expandir el sistema de pruebas puedes:

1. **Agregar más casos unitarios** en `cotizacion.test.js`
2. **Crear nuevos contextos** en `real-ai-test-runner.js`
3. **Añadir pruebas de integración** para otros servicios
4. **Implementar pruebas de carga** para endpoints críticos

Este sistema te permite validar que todos los cambios funcionen correctamente antes de deployar a producción. 🎉
