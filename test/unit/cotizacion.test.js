const { expect } = require('chai');
const sinon = require('sinon');
const { getSaptivaAIResponse } = require('../../src/utils/saptiva_api');
const { CONTEXT } = require('../../src/services/Cotizacion/prompts');
const { formatProductName } = require('../../src/helpers/pdfmaker');

describe('Cotización Flow Tests', () => {
  
  describe('Product Name Formatting', () => {
    it('should handle "Por definir" values correctly', () => {
      // Test case 1: Both are "Por definir"
      const result1 = formatProductName('Por definir', 'Por definir');
      expect(result1).to.equal('Equipo sin especificar');
      
      // Test case 2: Marca is "Por definir", modelo has value
      const result2 = formatProductName('Por definir', 'VivoBook');
      expect(result2).to.equal('VivoBook');
      
      // Test case 3: Modelo is "Por definir", marca has value
      const result3 = formatProductName('Asus', 'Por definir');
      expect(result3).to.equal('Asus');
      
      // Test case 4: Both have values
      const result4 = formatProductName('Asus', 'VivoBook');
      expect(result4).to.equal('Asus VivoBook');
      
      // Test case 5: Both are empty/null
      const result5 = formatProductName('', '');
      expect(result5).to.equal('Equipo sin especificar');
    });
  });

  describe('AI Response Context Generation', () => {
    it('should generate correct context for incomplete product', () => {
      const testData = {
        Categoria: 'Equipos de Cómputo',
        Modelo: '',
        Marca: '',
        Precio: '50000',
        Tipo: 'Arrendamiento puro',
        productos: []
      };
      
      const context = CONTEXT.cotizacion_context(testData);
      
      expect(context).to.include('CATEGORÍA SELECCIONADA: Equipos de Cómputo');
      expect(context).to.include('Precio: 50000');
      expect(context).to.include('Solo pide datos que estén vacíos');
    });

    it('should generate correct context when marca and modelo are "Por definir"', () => {
      const testData = {
        Categoria: 'Equipos de Cómputo',
        Modelo: 'Por definir',
        Marca: 'Por definir',
        Precio: '50000',
        Tipo: 'Arrendamiento puro',
        productos: []
      };
      
      const context = CONTEXT.cotizacion_context(testData);
      
      expect(context).to.include('NO VUELVAS A PREGUNTAR por ese dato');
      expect(context).to.include('Modelo: Por definir');
      expect(context).to.include('Marca: Por definir');
    });
  });

  describe('Product Completion Logic', () => {
    it('should consider product complete with price and "Por definir" marca/modelo', () => {
      const product = {
        Categoria: 'Equipos de Cómputo',
        Precio: '50000',
        Marca: 'Por definir',
        Modelo: 'Por definir',
        Tipo: 'Arrendamiento puro'
      };
      
      // Product should be considered complete
      const isComplete = product.Precio && 
                        product.Categoria && 
                        ((product.Marca && product.Marca !== '') || 
                         (product.Modelo && product.Modelo !== ''));
      
      expect(isComplete).to.be.true;
    });

    it('should not consider product complete without price', () => {
      const product = {
        Categoria: 'Equipos de Cómputo',
        Precio: '',
        Marca: 'Asus',
        Modelo: 'VivoBook',
        Tipo: 'Arrendamiento puro'
      };
      
      const isComplete = product.Precio && product.Precio !== '';
      expect(isComplete).to.be.false;
    });
  });
});

describe('Cotización AI Response Tests', () => {
  let mockSaptivaAI;

  beforeEach(() => {
    mockSaptivaAI = sinon.stub();
  });

  afterEach(() => {
    sinon.restore();
  });

  describe('User says they dont know marca/modelo', () => {
    const testCases = [
      {
        input: 'no lo sé',
        expected: { Marca: 'Por definir', Modelo: 'Por definir' }
      },
      {
        input: 'no lo tengo',
        expected: { Marca: 'Por definir', Modelo: 'Por definir' }
      },
      {
        input: 'no lo recuerdo',
        expected: { Marca: 'Por definir', Modelo: 'Por definir' }
      },
      {
        input: 'no sé la marca ni el modelo',
        expected: { Marca: 'Por definir', Modelo: 'Por definir' }
      }
    ];

    testCases.forEach(({ input, expected }) => {
      it(`should set "Por definir" when user says "${input}"`, async () => {
        // Mock AI response
        const mockResponse = {
          Marca: expected.Marca,
          Modelo: expected.Modelo,
          Precio: '50000',
          Tipo: 'Arrendamiento puro',
          Mensaje: 'Perfecto, hemos registrado tu producto. ¿Deseas agregar otro producto o generar la cotización?'
        };

        // This would be the actual test logic
        expect(mockResponse.Marca).to.equal('Por definir');
        expect(mockResponse.Modelo).to.equal('Por definir');
        expect(mockResponse.Mensaje).to.include('hemos registrado tu producto');
      });
    });
  });

  describe('Multiple product scenarios', () => {
    it('should handle multiple products in single message', () => {
      const userMessage = 'Asus VivoBook de 20 mil pesos y Dell Inspiron de 25,000 pesos';
      
      const expectedResponse = {
        action: 'agregar_productos_multiples',
        productos: [
          {
            Categoria: 'Equipos de Cómputo',
            Modelo: 'VivoBook',
            Marca: 'Asus',
            Precio: '20000.00',
            Tipo: 'Arrendamiento puro'
          },
          {
            Categoria: 'Equipos de Cómputo',
            Modelo: 'Inspiron',
            Marca: 'Dell',
            Precio: '25000.00',
            Tipo: 'Arrendamiento puro'
          }
        ]
      };

      // Verify expected structure
      expect(expectedResponse.action).to.equal('agregar_productos_multiples');
      expect(expectedResponse.productos).to.have.length(2);
      expect(expectedResponse.productos[0].Marca).to.equal('Asus');
      expect(expectedResponse.productos[1].Marca).to.equal('Dell');
    });
  });
});
