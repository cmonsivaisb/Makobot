// todo en minúsculas y sin tildes para hacer lookups más robustos.
const normalize = str =>
  str
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const rawMap = {
  'aguascalientes': 'AGS',
  'baja california norte': 'BCN',
  'baja california sur': 'BCS',
  'campeche': 'CAM',
  'chiapas': 'CHS',
  'chihuahua': 'CHI',
  'coahuila': 'COA',
  'colima': 'COL',
  'ciudad de méxico': 'CDMX',
  'ciudad de mexico': 'CDMX',
  'durango': 'DGO',
  'estado de méxico': 'EM',
  'estado de mexico': 'EM',
  'guanajuato': 'GTO',
  'guerrero': 'GRO',
  'hidalgo': 'HGO',
  'jalisco': 'JAL',
  'michoacán': 'MICH',
  'michoacan': 'MICH',
  'morelos': 'MOR',
  'nayarit': 'NAY',
  'nuevo león': 'NL',
  'nuevo leon': 'NL',
  'oaxaca': 'OAX',
  'puebla': 'PUE',
  'querétaro': 'QRO',
  'queretaro': 'QRO',
  'quintana roo': 'QR',
  'san luis potosí': 'SLP',
  'san luis potosi': 'SLP',
  'sinaloa': 'SIN',
  'sonora': 'SON',
  'tabasco': 'TAB',
  'tamaulipas': 'TAM',
  'tlaxcala': 'TLAX',
  'veracruz': 'VER',
  'yucatán': 'YUC',
  'yucatan': 'YUC',
  'zacatecas': 'ZAC'
};

const stateCodes = {};
for (const key in rawMap) {
  stateCodes[ normalize(key) ] = rawMap[key];
}

function getStateCode(name = '') {
  return stateCodes[ normalize(name) ] || null;
}

module.exports = { getStateCode };
