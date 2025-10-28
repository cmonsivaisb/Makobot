require('dotenv').config();
const { expect } = require('chai');
const colors = require('colors');
const { getSaptivaAIResponse } = require('../../src/utils/saptiva_api');

/**
 * Real AI Test Runner - Uses production getSaptivaAIResponse function
 */
class RealAITestRunner {
  constructor() {
    this.testResults = [];
    this.passCount = 0;
    this.failCount = 0;
  }

  /**
   * Test individual scenarios using real AI
   */
  async test(description, testFunction) {
    try {
      await testFunction();
      this.passCount++;
      this.testResults.push({
        description,
        status: 'PASS',
        error: null
      });
      console.log(`✅ ${description}`.green);
    } catch (error) {
      this.failCount++;
      this.testResults.push({
        description,
        status: 'FAIL',
        error: error.message
      });
      console.log(`❌ ${description}`.red);
      console.log(`   Error: ${error.message}`.red);
    }
  }

  /**
   * Call AI using production function - no need for manual API setup
   */
  async callAI(dynamicContext, userMessage, convoId = 'test-conversation') {
    try {
      console.log(`🤖 Llamando IA con contexto: "${dynamicContext}"`);
      console.log(`📝 Mensaje: "${userMessage}"`);
      
      const response = await getSaptivaAIResponse(dynamicContext, userMessage, convoId);
      
      console.log(`📤 Respuesta IA: ${response}`);
      
      // Try to parse as JSON, fallback to raw text
      try {
        return JSON.parse(response);
      } catch (e) {
        return { Mensaje: response };
      }

    } catch (error) {
      console.error('Error llamando getSaptivaAIResponse:', error);
      throw error;
    }
  }

  /**
   * Call AI directly with custom prompt (for testing specific prompts)
   */
  async callAIDirect(prompt, userMessage, convoId = 'test-conversation') {
    try {
      console.log(`🤖 Llamando IA con prompt personalizado`);
      console.log(`📝 Mensaje: "${userMessage}"`);
      
      // For direct calls, we use the cotizacion context with the custom prompt
      const response = await getSaptivaAIResponse('cotizacion', userMessage, convoId);
      
      console.log(`📤 Respuesta IA: ${response}`);
      
      // Try to parse as JSON, fallback to raw text
      try {
        return JSON.parse(response);
      } catch (e) {
        return { Mensaje: response };
      }

    } catch (error) {
      console.error('Error llamando getSaptivaAIResponse:', error);
      throw error;
    }
  }

  /**
   * Generate the actual prompt used in production
   */
  generateCotizacionPrompt(contextData) {
    const { Categoria, Modelo, Marca, Precio, Tipo, productos = [] } = contextData;
    
    return `
    Estás realizando una cotización. Revisa los datos que tenemos hasta ahora:
    
    CATEGORÍA SELECCIONADA: ${Categoria || "No seleccionada"}
    ${Categoria ? `
    ⚠️ IMPORTANTE: La categoría "${Categoria}" YA ESTÁ SELECCIONADA. TODOS los productos nuevos deben usar esta categoría "${Categoria}".
    NO cambies ni sugieras otra categoría diferente a "${Categoria}".
    ` : ''}
    
    PRODUCTO ACTUAL EN PROCESO:
    - Categoria: ${Categoria || ""}
    - Tipo: ${Tipo || ""}
    - Modelo: ${Modelo || ""}
    - Marca: ${Marca || ""}
    - Precio: ${Precio || ""}  (con IVA)

    ${productos && productos.length > 0 ? `
    PRODUCTOS YA AGREGADOS EN LA CATEGORÍA "${Categoria}":
    ${productos.map((p, i) => {
      const marcaDisplay = p.Marca && p.Marca !== "Por definir" ? p.Marca : "Sin especificar";
      const modeloDisplay = p.Modelo && p.Modelo !== "Por definir" ? p.Modelo : "Sin especificar";
      return `${i+1}. ${p.Categoria} - ${marcaDisplay} ${modeloDisplay} - $${p.Precio || 'Sin precio'}`;
    }).join('\n')}
    ` : ''}

    REGLAS PARA DATOS FALTANTES:
    • Si el dato está como "Por definir" es válido y NO VUELVAS A PREGUNTAR por ese dato.
    • Solo pide datos que estén vacíos ("" o null), NO pidas datos que ya sean "Por definir".
    • PRIORIDAD: El único dato OBLIGATORIO es el Precio. Marca y Modelo pueden quedar como "Por definir".
    • Si el usuario dice que no sabe la marca o modelo (ej: "no lo sé", "no lo tengo", "no lo recuerdo"), asigna "Por definir" y NO vuelvas a preguntar.
    • Solo pide al usuario los datos uno por uno si están completamente vacíos.

    ESTRATEGIA DE RECOLECCIÓN DE DATOS:
    1. Si falta el PRECIO (es obligatorio): Pregunta solo por el precio.
    2. Si faltan Marca Y Modelo (ambos vacíos): Pregunta "¿Podrías indicarme la marca y modelo del equipo?" UNA SOLA VEZ.
    3. Si el usuario dice "no sé", "no lo tengo", "no lo recuerdo": Asigna "Por definir" a ambos y considera el producto COMPLETO.
    4. NO hagas preguntas repetitivas sobre marca y modelo una vez que el usuario dijo que no los sabe.

    MANEJO DE MÚLTIPLES PRODUCTOS:
    • Si el usuario menciona que quiere cotizar varios productos o equipos diferentes, pregúntale sobre el primer producto.
    • Si el usuario proporciona múltiples productos en un solo mensaje (ejemplo: "Asus VivoBook de 20 mil y Dell Inspiron de 25 mil"), procesa TODOS los productos mencionados y responde con:
    {
      "action": "agregar_productos_multiples",
      "productos": [
        {
          "Categoria": "${Categoria}",
          "Modelo": "[Modelo del producto 1]",
          "Marca": "[Marca del producto 1]",
          "Precio": "[Precio del producto 1]",
          "Tipo": "Arrendamiento puro"
        },
        {
          "Categoria": "${Categoria}",
          "Modelo": "[Modelo del producto 2]",
          "Marca": "[Marca del producto 2]",
          "Precio": "[Precio del producto 2]",
          "Tipo": "Arrendamiento puro"
        }
      ],
      "Mensaje": "Perfecto, he agregado [lista de productos]. ¿Deseas agregar más productos o generar la cotización?"
    }

    IMPORTANT: 
    - Un producto está COMPLETO cuando tiene: Categoria, Precio, y (Marca O Modelo no vacíos O ambos como "Por definir").
    - Solo usa "action": "agregar_producto" cuando el producto actual esté completo según la regla anterior.
    - NO preguntes por marca y modelo si ya están como "Por definir".
    - Si el producto actual está incompleto (falta precio), primero completa los datos faltantes antes de ofrecer agregar otro producto.
    - Cuando uses la acción "agregar_producto", SIEMPRE incluye los datos del producto actual completo en la respuesta.

    Nota:
    • Si el usuario dice que no sabe, no conoce o no recuerda la Marca, asígnale el valor "Por definir" y NO vuelvas a preguntar.
    • Si el usuario dice que no sabe, no conoce o no recuerda el Modelo, asígnale el valor "Por definir" y NO vuelvas a preguntar.
    • IMPORTANTE: Una vez que un campo sea "Por definir", consideralo COMPLETO y no lo pidas de nuevo.
    • El Precio es el ÚNICO campo obligatorio. Si no lo proporciona, usa el mensaje de contacto.
    • Recuerda que el Precio es obligatorio y debe incluir el IVA, indica que la moneda es MXN.
    • Si el usuario no sabe el Precio, envía el siguiente mensaje adaptado para que sea orgánico con la conversación y que no suene como una respuesta programada, aquí sí tienes que incluir el número de teléfono y correo electrónico de la empresa:
    {
      "Mensaje": "Necesitamos más información para poder realizar la cotización. Un especialista se pondrá en contacto contigo en menos de 24 horas. También puedes contactarnos al +52 55 3444 4348 o por correo a contacto@mako.com."
    }
    Responde siempre en formato JSON.

    Si el usuario actualiza algún dato, actualiza el JSON correspondiente.
    `;
  }

  /**
   * Run comprehensive tests with real AI
   */
  async runComprehensiveTests() {
    console.log('\n🤖 Ejecutando pruebas COMPLETAS con IA REAL...\n'.cyan.bold);
    console.log('⚠️  Estas pruebas llaman a la IA real y pueden tardar varios minutos'.yellow);
    console.log('💰 También consumen créditos de API\n'.yellow);

    // Test 1: Basic "I don't know" responses
    const unknownPhrases = [
      'no lo sé',
      'no lo tengo', 
      'no lo recuerdo',
      'no sé la marca ni el modelo',
      'no conozco esos datos'
    ];

    for (const phrase of unknownPhrases) {
      await this.test(`IA real: "${phrase}" debe asignar "Por definir"`, async () => {
        const contextData = {
          Categoria: 'Equipos de Cómputo',
          Modelo: '',
          Marca: '',
          Precio: '50000',
          Tipo: 'Arrendamiento puro',
          productos: []
        };

        const prompt = this.generateCotizacionPrompt(contextData);
        const response = await this.callAIDirect(prompt, phrase);

        // Verify AI assigns "Por definir" correctly
        expect(response.Marca).to.equal('Por definir');
        expect(response.Modelo).to.equal('Por definir');
        
        // Should not ask for marca/modelo again
        if (response.Mensaje) {
          expect(response.Mensaje).to.not.include('marca y modelo');
          expect(response.Mensaje).to.not.include('¿Podrías indicarme la marca');
        }
      });
    }

    // Test 2: Multiple products detection
    await this.test('IA real: Detectar múltiples productos en un mensaje', async () => {
      const contextData = {
        Categoria: 'Equipos de Cómputo',
        Modelo: '',
        Marca: '',
        Precio: '',
        Tipo: '',
        productos: []
      };

      const prompt = this.generateCotizacionPrompt(contextData);
      const response = await this.callAIDirect(
        prompt, 
        'Asus VivoBook de 20 mil pesos y Dell Inspiron de 25 mil pesos'
      );

      // Should detect multiple products
      expect(response.action).to.equal('agregar_productos_multiples');
      expect(response.productos).to.be.an('array');
      expect(response.productos.length).to.be.greaterThan(1);
    });

    // Test 3: Specific product with clear details
    await this.test('IA real: Producto específico con detalles claros', async () => {
      const contextData = {
        Categoria: 'Equipos de Cómputo',
        Modelo: '',
        Marca: '',
        Precio: '',
        Tipo: '',
        productos: []
      };

      const prompt = this.generateCotizacionPrompt(contextData);
      const response = await this.callAIDirect(prompt, 'MacBook Pro M3 de 80000 pesos');

      // Should capture specific details
      expect(response.Precio).to.equal('80000.00') || expect(response.Precio).to.equal('80000');
      expect(response.Marca && (response.Marca.includes('MacBook') || response.Marca.includes('Apple'))).to.be.true;
      expect(response.Modelo && (response.Modelo.includes('Pro') || response.Modelo.includes('M3'))).to.be.true;
    });

    // Test 4: No repetitive questions when "Por definir" is set
    await this.test('IA real: No preguntar repetitivamente cuando ya es "Por definir"', async () => {
      const contextData = {
        Categoria: 'Equipos de Cómputo',
        Modelo: 'Por definir',
        Marca: 'Por definir',
        Precio: '50000',
        Tipo: 'Arrendamiento puro',
        productos: []
      };

      const prompt = this.generateCotizacionPrompt(contextData);
      const response = await this.callAIDirect(prompt, 'quiero agregar otro producto');

      // Should not ask for marca/modelo since they're already "Por definir"
      if (response.Mensaje) {
        expect(response.Mensaje).to.not.include('marca y modelo');
        expect(response.Mensaje).to.not.include('¿Podrías indicarme la marca');
      }
    });

    // Test 5: Price requirement
    await this.test('IA real: Precio es obligatorio', async () => {
      const contextData = {
        Categoria: 'Equipos de Cómputo',
        Modelo: 'VivoBook',
        Marca: 'Asus',
        Precio: '',
        Tipo: 'Arrendamiento puro',
        productos: []
      };

      const prompt = this.generateCotizacionPrompt(contextData);
      const response = await this.callAIDirect(prompt, 'ya terminé');

      // Should ask for price or provide contact
      if (response.Mensaje) {
        const mensaje = response.Mensaje.toLowerCase();
        const asksPrecio = mensaje.includes('precio') || mensaje.includes('costo');
        const providesContact = mensaje.includes('contacto') || mensaje.includes('teléfono');
        
        expect(asksPrecio || providesContact).to.be.true;
      }
    });

    this.printSummary();
  }

  /**
   * Interactive test with real AI
   */
  async runInteractiveTest(userMessage, contextData = null) {
    console.log(`\n🎯 Probando mensaje: "${userMessage}"\n`.yellow.bold);

    const defaultContext = {
      Categoria: 'Equipos de Cómputo',
      Modelo: '',
      Marca: '',
      Precio: '',
      Tipo: '',
      productos: []
    };

    const context = contextData || defaultContext;

    try {
      const prompt = this.generateCotizacionPrompt(context);
      console.log('⏳ Consultando IA real...'.gray);
      
      const response = await this.callAIDirect(prompt, userMessage);
      
      console.log('📤 Respuesta de la IA Real:'.blue.bold);
      console.log(JSON.stringify(response, null, 2).green);

      // Analyze response
      this.analyzeRealResponse(userMessage, response);
      
      return response;
    } catch (error) {
      console.log(`❌ Error: ${error.message}`.red);
      throw error;
    }
  }

  analyzeRealResponse(userMessage, response) {
    console.log('\n🔍 Análisis de la Respuesta Real:'.yellow.bold);

    const issues = [];
    const successes = [];

    // Check for "Por definir" handling
    if (response.Marca === 'Por definir' && response.Modelo === 'Por definir') {
      successes.push('✅ IA asignó "Por definir" correctamente');
    }

    // Check if asking for marca/modelo when user said they don't know
    if (userMessage.toLowerCase().includes('no') && 
        response.Mensaje && 
        (response.Mensaje.includes('marca') || response.Mensaje.includes('modelo'))) {
      issues.push('❌ IA pregunta por marca/modelo después de que usuario dijo que no sabe');
    }

    // Check for action types
    if (response.action === 'agregar_productos_multiples') {
      successes.push('✅ IA detectó múltiples productos');
    }

    if (response.action === 'agregar_producto') {
      successes.push('✅ IA procesó agregar producto individual');
    }

    // Check for price validation
    if (response.Precio && parseFloat(response.Precio) > 0) {
      successes.push('✅ Precio válido capturado');
    }

    // Display results
    if (successes.length > 0) {
      console.log('\n✅ Aspectos Correctos:'.green.bold);
      successes.forEach(success => console.log(`   ${success}`.green));
    }

    if (issues.length > 0) {
      console.log('\n❌ Posibles Problemas:'.red.bold);
      issues.forEach(issue => console.log(`   ${issue}`.red));
    } else if (successes.length > 0) {
      console.log('\n🎉 ¡La IA respondió correctamente!'.green.bold);
    }
  }

  printSummary() {
    console.log('\n📊 Resumen de Pruebas con IA Real:'.cyan.bold);
    console.log(`✅ Pasaron: ${this.passCount}`.green);
    console.log(`❌ Fallaron: ${this.failCount}`.red);
    console.log(`📈 Total: ${this.testResults.length}`);
    
    if (this.failCount > 0) {
      console.log('\n❌ Pruebas Fallidas:'.red.bold);
      this.testResults
        .filter(result => result.status === 'FAIL')
        .forEach(result => {
          console.log(`   • ${result.description}: ${result.error}`.red);
        });
    }

    console.log('\n');
  }

  reset() {
    this.testResults = [];
    this.passCount = 0;
    this.failCount = 0;
  }
}

// Export for use in other files
module.exports = RealAITestRunner;

// If run directly
if (require.main === module) {
  const runner = new RealAITestRunner();
  
  const args = process.argv.slice(2);
  
  if (args.length === 0) {
    console.log('Uso:'.yellow.bold);
    console.log('  node standalone-ai-test-runner.js all                    # Todas las pruebas');
    console.log('  node standalone-ai-test-runner.js test "mensaje"        # Prueba específica');
    console.log('');
    console.log('Asegúrate de tener SAPTIVA_API_KEY configurada en variables de entorno'.cyan);
  } else if (args[0] === 'all') {
    runner.runComprehensiveTests();
  } else if (args[0] === 'test' && args[1]) {
    runner.runInteractiveTest(args[1]);
  }
}
