
// Constantes para RFC de documentos
const RFC_FIELDS = [
    "BBVA RFC",
    "BNM_RFC",
    "PERFILES_RFC",
    "AZTK_RFC",
    "BNT_RFC",
    "HSBC_RFC",
    "SCOT_RFC",
    "BCP_RFC",
    "AFIRME_RFC",
    "NU_RFC",
    'EC_RFC'
];

const DOCUMENT_STATUS = {
    EN_ESPERA: "En Espera",
    ANALIZANDO: "Analizando",
    ANALIZADO: "Analizado",
    RECHAZADO: "Rechazado",
};

const possibleFormats = [
    'd MMM yyyy',    // Para formato '31 dic 2024'
    'dd MMM yyyy',   // Para formato con día de dos dígitos
    'dd/MM/yyyy',    // Para formato numérico
    'dd/MMMM/yyyy',  // Para formato con mes completo
    'dd-MMM-yyyy',   // Para formato con guiones
    "d 'de' MMMM yyyy" // Para formato con 'de'
]

/**
 * Obtiene los documentos requeridos para un régimen específico
 * @param {string} userRegimen - Régimen del usuario
 * @returns {Object} Objeto con documentos requeridos y prompts
 */
function getDocumentRequirements(userRegimen) {
    switch (userRegimen) {
        case "PFAE":
        case "PF":
            return {
                requiredDocs: [
                    "ID",
                    "Comprobante de Domicilio",
                    "Constancia de Situación Fiscal",
                    "Comprobante de Ingresos 1",
                    "Comprobante de Ingresos 2",
                    "Comprobante de Ingresos 3",
                    "Comprobante de Ingresos aval 1",
                    "Comprobante de Ingresos aval 2",
                    "Comprobante de Ingresos aval 3",
                    // "Declaración Anual de Impuestos",
                ],
                docPrompts: {
                    ID: "Identificación oficial (INE o pasaporte) vigente.",
                    "Comprobante de Domicilio":
                        "Comprobante de domicilio (no mayor a 3 meses).",
                    "Constancia de Situación Fiscal":
                        "Constancia de situación fiscal (no mayor a 6 meses).",
                    "Comprobante de Ingresos 1":
                        "Comprobante de ingresos 1er mes.",
                    "Comprobante de Ingresos 2":
                        "Comprobante de ingresos 2do mes.",
                    "Comprobante de Ingresos 3":
                        "Comprobante de ingresos 3er mes.",
                    "Comprobante de Ingresos aval 1":
                        "Comprobante de ingresos del aval 1er mes.",
                    "Comprobante de Ingresos aval 2":
                        "Comprobante de ingresos del aval 2do mes.",
                    "Comprobante de Ingresos aval 3":
                        "Comprobante de ingresos del aval 3er mes.",
                    // "Declaración Anual de Impuestos":
                    //     "Declaración anual de impuestos (últimos 2 años).",
                    // "Relación Patrimonial": "Relación patrimonial (Esta es opcional).",
                },
                docMessage: {
                    ID: "Identificación oficial",
                    "Comprobante de Domicilio":
                        "Comprobante de domicilio",
                    "Constancia de Situación Fiscal":
                        "Constancia de situación fiscal",
                    "Comprobante de Ingresos 1":
                        "Comprobante de ingresos 1er mes.",
                    "Comprobante de Ingresos 2":
                        "Comprobante de ingresos 2do mes.",
                    "Comprobante de Ingresos 3":
                        "Comprobante de ingresos 3er mes.",
                    "Comprobante de Ingresos aval 1":
                        "Comprobante de ingresos del aval 1er mes.",
                    "Comprobante de Ingresos aval 2":
                        "Comprobante de ingresos del aval 2do mes.",
                    "Comprobante de Ingresos aval 3":
                        "Comprobante de ingresos del aval 3er mes.",
                    // "Declaración Anual de Impuestos":
                    //     "Declaración anual de impuestos (últimos 2 años).",
                    // "Relación Patrimonial": "Relación patrimonial (Esta es opcional).",
                },
            };

        default:
            return {
                requiredDocs: [
                    "Acta Constitutiva",
                    // "Poder Notarial",
                    "Identificación Rep. Legal",
                    //"Identificación Accionista",
                    "Comprobante de Domicilio",
                    "Constancia de Situación Fiscal",
                    //"Estados Financieros",
                ],
                docPrompts: {
                    "Acta Constitutiva":
                        "Acta constitutiva de la empresa (copia legible).",
                    // "Poder Notarial": "Poder notarial del representante legal.",
                    "Identificación Rep. Legal":
                        "Identificación oficial vigente del representante legal y accionista.",
                    //"Identificación Accionista":
                    //    "Identificación oficial vigente del accionista.",
                    "Comprobante de Domicilio":
                        "Comprobante de domicilio donde estará el equipo (no mayor a 3 meses).",
                    "Constancia de Situación Fiscal":
                        "Constancia de situación fiscal (no mayor a 6 meses).",
                    "Modificaciones accionarias":
                        "Modificaciones accionarias (si existen, esta es opcional).",
                    "Información Financiera":
                        "Información financiera de avales. (Esta es opcional).",
                    // "Estados Financieros":
                    //     "Estados financieros (últimos 2 años, calendario y parcial).",
                },
            };
    }
};

module.exports = {
    RFC_FIELDS,
    DOCUMENT_STATUS,
    possibleFormats,
    getDocumentRequirements,
};