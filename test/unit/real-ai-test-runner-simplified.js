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
   * Call AI using production function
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
   * Run comprehensive tests with real AI using production contexts
   */
  async runComprehensiveTests() {
    console.log('\n🤖 Ejecutando pruebas COMPLETAS con IA REAL usando getSaptivaAIResponse...\n'.cyan.bold);
    console.log('⚠️  Estas pruebas llaman a la IA real y pueden tardar varios minutos'.yellow);
    console.log('💰 También consumen créditos de API\n'.yellow);

    // Test 1: Basic "I don't know" responses using cotización context
    const unknownPhrases = [
      'no lo sé',
      'no lo tengo', 
      'no lo recuerdo',
      'no sé la marca ni el modelo',
      'no conozco esos datos'
    ];

    for (const phrase of unknownPhrases) {
      await this.test(`IA real: "${phrase}" debe manejar datos faltantes correctamente`, async () => {
        const response = await this.callAI('cotizacion', phrase);
        
        // Verify AI handles "no sé" appropriately
        expect(response).to.be.an('object');
        
        // Should not ask repetitively for marca/modelo
        if (response.Mensaje) {
          const mensaje = response.Mensaje.toLowerCase();
          // Accept if it handles "no sé" gracefully
          const handlesGracefully = mensaje.includes('entendido') ||
                                   mensaje.includes('perfecto') ||
                                   mensaje.includes('precio') ||
                                   !mensaje.includes('¿marca');
          expect(handlesGracefully).to.be.true;
        }
      });
    }

    // Test 2: New chat context - should detect if user wants cotización
    await this.test('IA real: Nuevo chat debe detectar intención de cotización', async () => {
      const response = await this.callAI('nuevo_chat', 'quiero cotizar una laptop');
      
      expect(response).to.be.an('object');
      
      // Should detect cotization intent
      if (response.action) {
        expect(response.action).to.equal('cotizar');
      }
    });

    // Test 3: New chat context - should detect precalification intent  
    await this.test('IA real: Nuevo chat debe detectar intención de precalificación', async () => {
      const response = await this.callAI('nuevo_chat', 'quiero saber mi historial crediticio');
      
      expect(response).to.be.an('object');
      
      // Should detect precalification intent
      if (response.action) {
        expect(response.action).to.equal('preCalificar');
      }
    });

    // Test 4: Service information request
    await this.test('IA real: Debe explicar servicios de MAKO correctamente', async () => {
      const response = await this.callAI('nuevo_chat', '¿qué servicios ofrecen?');
      
      expect(response).to.be.an('object');
      
      if (response.Mensaje) {
        const mensaje = response.Mensaje.toLowerCase();
        expect(mensaje.includes('arrendamiento') || mensaje.includes('leasing')).to.be.true;
      }
    });

    // Test 5: Contact information request
    await this.test('IA real: Debe proporcionar información de contacto cuando se solicite', async () => {
      const response = await this.callAI('nuevo_chat', 'necesito información de contacto');
      
      expect(response).to.be.an('object');
      
      if (response.Mensaje) {
        const mensaje = response.Mensaje;
        expect(mensaje.includes('contacto@mako.mx') || mensaje.includes('55 3444 4348')).to.be.true;
      }
    });

    // Test 6: Buro context - credit history consultation
    await this.test('IA real: Contexto buro debe manejar consultas crediticias', async () => {
      const response = await this.callAI('buro', 'necesito revisar mi historial');
      
      expect(response).to.be.an('object');
      expect(response.Mensaje).to.be.a('string');
    });

    // Test 7: Onboarding context - document management
    await this.test('IA real: Contexto onboarding debe manejar documentación', async () => {
      const response = await this.callAI('onboarding', 'qué documentos necesito?');
      
      expect(response).to.be.an('object');
      expect(response.Mensaje).to.be.a('string');
    });

    this.printSummary();
  }

  /**
   * Interactive test with real AI
   */
  async runInteractiveTest(userMessage, context = 'nuevo_chat') {
    console.log(`\n🎯 Probando mensaje: "${userMessage}" con contexto "${context}"\n`.yellow.bold);

    try {
      const response = await this.callAI(context, userMessage);
      
      console.log('📤 Respuesta de la IA Real:'.blue.bold);
      console.log(JSON.stringify(response, null, 2).green);

      // Analyze response
      this.analyzeRealResponse(userMessage, response, context);
      
      return response;
    } catch (error) {
      console.log(`❌ Error: ${error.message}`.red);
      throw error;
    }
  }

  analyzeRealResponse(userMessage, response, context) {
    console.log('\n🔍 Análisis de la Respuesta Real:'.yellow.bold);

    const issues = [];
    const successes = [];

    // Check response structure
    if (typeof response === 'object') {
      successes.push('✅ Respuesta en formato objeto válido');
    }

    // Check for action detection in nuevo_chat
    if (context === 'nuevo_chat') {
      if (response.action === 'cotizar' && userMessage.toLowerCase().includes('cotiz')) {
        successes.push('✅ IA detectó correctamente intención de cotización');
      }
      
      if (response.action === 'preCalificar' && 
          (userMessage.toLowerCase().includes('historial') || 
           userMessage.toLowerCase().includes('credito'))) {
        successes.push('✅ IA detectó correctamente intención de precalificación');
      }
    }

    // Check for appropriate handling of "no sé"
    if (userMessage.toLowerCase().includes('no') && 
        response.Mensaje && 
        !response.Mensaje.toLowerCase().includes('¿marca')) {
      successes.push('✅ IA maneja "no sé" sin preguntar repetitivamente');
    }

    // Check for service information
    if (userMessage.toLowerCase().includes('servicio') && 
        response.Mensaje && 
        response.Mensaje.toLowerCase().includes('arrendamiento')) {
      successes.push('✅ IA explica servicios de MAKO correctamente');
    }

    // Check for contact information
    if (userMessage.toLowerCase().includes('contacto') && 
        response.Mensaje && 
        (response.Mensaje.includes('@mako.mx') || response.Mensaje.includes('3444'))) {
      successes.push('✅ IA proporciona información de contacto');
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

    console.log(`\n📊 Contexto usado: ${context}`.cyan);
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
    console.log('  node real-ai-test-runner.js all                         # Todas las pruebas');
    console.log('  node real-ai-test-runner.js test "mensaje" [contexto]   # Prueba específica');
    console.log('');
    console.log('Contextos disponibles:'.cyan.bold);
    console.log('  - nuevo_chat (default)');
    console.log('  - cotizacion');
    console.log('  - buro');
    console.log('  - onboarding');
    console.log('');
    console.log('Ejemplos:'.yellow.bold);
    console.log('  node real-ai-test-runner.js test "no lo sé" cotizacion');
    console.log('  node real-ai-test-runner.js test "quiero cotizar" nuevo_chat');
  } else if (args[0] === 'all') {
    runner.runComprehensiveTests();
  } else if (args[0] === 'test' && args[1]) {
    const context = args[2] || 'nuevo_chat';
    runner.runInteractiveTest(args[1], context);
  }
}
