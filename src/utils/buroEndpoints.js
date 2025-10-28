const axios = require('axios');
const fs = require('fs');
const path = require('path');
const { createDynamicBuroRequest, createDynamicBuroRequestPFAE, createDynamicBuroRequestPM } = require('./buroRequest');
const { findOrCreateBuro } = require('../controllers/webhook.controller');
const { updateBuro } = require('../controllers/buro.controller');
const { getUserRazon, getUserRegimen } = require('../controllers/cotizacion.controller');
const { getBuroPassword, getBuroPasswordPM } = require('../controllers/buro.controller');
const { findOrCreateBuroShareholder, updateBuroShareholder, isBuroShareholderDataValid } = require("../controllers/buroShareholder.controller");

// Load environment variables
const {
    BURO_CLIENT_ID_DEV,
    BURO_CLIENT_SECRET_DEV,
    BURO_CLIENT_ID_PROD,
    BURO_CLIENT_SECRET_PROD,
    BURO_CLIENT_ID_PROD_PM,
    BURO_CLIENT_SECRET_PROD_PM,
    BURO_TOKEN_URL_DEV,
    BURO_TOKEN_URL_DEV_PM,
    BURO_TOKEN_URL_PROD,
    BURO_REPORT_URL_DEV,
    BURO_REPORT_URL_DEV_PM,
    BURO_REPORT_URL_PROD,
    BURO_REPORT_URL_PROD_PM,
    BURO_CLIENT_ID_DEV_PM,
    BURO_CLIENT_SECRET_DEV_PM,
    BURO_USERNAME,
    BURO_USERNAME_PM,
    IS_PROD,
} = process.env;

// Set API URLs and credentials based on environment
async function getBuroConfig(userRegimen) {
  const isProd = IS_PROD === 'true';
  console.log("Regimen en getBuroConfig: ", userRegimen)
  if (!isProd) {
    // MOD DEV
    if (userRegimen === 'PM' || userRegimen === 'PFAE'){
      return {
        tokenUrl: BURO_TOKEN_URL_DEV_PM,
        reportUrl: BURO_REPORT_URL_DEV_PM,
        clientId: BURO_CLIENT_ID_DEV_PM,
        clientSecret: BURO_CLIENT_SECRET_DEV_PM,
        username: null,
        password: null,
        scope: null,
        grantType: 'client_credentials'
      }
    }
    return {
      tokenUrl: BURO_TOKEN_URL_DEV,
      reportUrl: BURO_REPORT_URL_DEV,
      clientId: BURO_CLIENT_ID_DEV,
      clientSecret: BURO_CLIENT_SECRET_DEV,
      // For dev, we don't need these
      username: null,
      password: null,
      scope: null,
      grantType: 'client_credentials'
    };
  } else {
    // MOD PROD
    if (userRegimen === 'PM' || userRegimen === 'PFAE') {
      const rawPasswordPM = await getBuroPasswordPM();
      return {
        tokenUrl:    BURO_TOKEN_URL_PROD,
        reportUrl:   BURO_REPORT_URL_PROD_PM,
        clientId:    BURO_CLIENT_ID_PROD_PM,
        clientSecret: BURO_CLIENT_SECRET_PROD_PM,
        username:    BURO_USERNAME_PM,
        password:    rawPasswordPM,
        scope:       'PMscope',
        grantType:   'password'
      };
    }

     // PF (Persona Física)
    const rawPassword = await getBuroPassword();
    return {
      tokenUrl:    BURO_TOKEN_URL_PROD,
      reportUrl:   BURO_REPORT_URL_PROD,
      clientId:    BURO_CLIENT_ID_PROD,
      clientSecret: BURO_CLIENT_SECRET_PROD,
      username:    BURO_USERNAME,
      password:    rawPassword,
      scope:       'PFscope',
      grantType:   'password'
    };

  }
}

/**
 * Get an authentication token from the Buro API.
 * @returns {Promise<string>} The access token.
 */
async function getBuroToken(userRegimen) {
  try {
    const config = await getBuroConfig(userRegimen);

    console.log('Buro token config:', config);

    let bodyParams = null;
    
    if (config.grantType === 'client_credentials') {
      bodyParams = new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        grant_type: config.grantType,
      });
    } else {
      // grant_type = password (PF o PM)
      bodyParams = new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        username: config.username,
        password: config.password,
        Scope: config.scope,
        grant_type: config.grantType,
      });
    }

    const response = await axios.post(config.tokenUrl, bodyParams, {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    });

    return response.data.access_token;
  } catch (error) {
    console.error('Error fetching Buro token:', error.response?.data || error.message);
    throw new Error('Failed to get Buro token.');
  }
}

/**
 * Build the request and fetch the Buro report
 * (using either dev.json or dynamic JSON).
 */
async function getBuroReport(token, userData, userRegimen) {
  try {
    const config = await getBuroConfig(userRegimen);

    let requestBody;
    if (IS_PROD === 'true') {
      // Modo producción => JSON dinámico
      if (userRegimen === 'PFAE') {
        requestBody = createDynamicBuroRequestPFAE(userData);
      } else if (userRegimen === 'PM') {
        requestBody = createDynamicBuroRequestPM(userData);
      } else {
        requestBody = createDynamicBuroRequest(userData);
      }
    } else {
      if (userRegimen === 'PF') {
        // Modo dev => leemos dev.json
        requestBody = JSON.parse(fs.readFileSync(path.join(__dirname, 'dev.json'), 'utf8'));
      } else if (userRegimen === 'PM') {
        // Modo dev => leemos devPM.json
        requestBody = JSON.parse(fs.readFileSync(path.join(__dirname, 'devPM.json'), 'utf8'));
      } else {
        requestBody = JSON.parse(fs.readFileSync(path.join(__dirname, 'devPFAE.json'), 'utf8'));
    }
  }

    const response = await axios.post(config.reportUrl, requestBody, {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });

    return response.data;
  } catch (error) {
    console.error('Error fetching Buro report:', error);
    console.error('Error fetching Buro report:', error.response?.data || error.message);
    throw new Error('Failed to fetch Buro credit report.');
  }
}

/**
 * Process Buro data (get token, build the report request, fetch, store, check score).
 */
async function processBuroData(userNumber, isShareholder = false) {
    try {
        console.log(`Processing Buro data for user: ${userNumber}`);
        let userRegimen = null;
        let userData = null;
        // 1. Get user data from DB
        if (isShareholder) {
          userRegimen = "PFAE"
          userData = await findOrCreateBuroShareholder(userNumber);
        } else {
          userRegimen = await getUserRegimen(userNumber)
          userData = await findOrCreateBuro(userNumber);
          console.log("Userdata: ", userRegimen, userData)
        }
        // userData => { Name, RFC, Birthday, HomeAddress, userRegimen, ... }

        // let regimen = 'PFAE';
        // if (userData.userRegimen && userData.userRegimen.includes('PM')) {
        //   regimen = 'PM';
        //   const razonSocial = await getUserRazon(userNumber) || "Razón social no disponible";
        //   userData.razon = razonSocial;
        // }

        // 2. Get the token
        const token = await getBuroToken(userRegimen);
        console.log(`Received token: ${token}`);

        // 3. Get report from Buro
        console.log("Userdata in processBuroData: ", userData)
        const reportResponse = await getBuroReport(token, userData, userRegimen);
        console.log('Received Buro API response:', reportResponse);

        // 4. Store the entire response in the DB
        if (isShareholder) {
          await updateBuroShareholder(userNumber, { Response: JSON.stringify(reportResponse) });
        }
        else {
          await updateBuro(userNumber, { Response: JSON.stringify(reportResponse) });
        }

        // 5. Check score if userRegimen is persona física
        let valorScore = null;
        if (reportResponse.scoreBuroCredito && reportResponse.scoreBuroCredito.length > 0) {
            valorScore = parseInt(reportResponse.scoreBuroCredito[0].valorScore, 10);
        }

        // Por ejemplo, si userRegimen = "PFAE"
        if (
            (userRegimen === "PFAE") &&
            valorScore !== null &&
            valorScore < 550
        ) {
            // => Rechazar
            if (isShareholder) {
              await updateBuroShareholder(userNumber, { Rechazado: true, MotivoRechazo: "Score < 550" });
            } else {
              await updateBuro(userNumber, { Rechazado: true, MotivoRechazo: "Score < 550" });
            }
            return { success: false, message: "Usuario rechazado por score < 550" };
        }

        // 6. Si no fue rechazado
        console.log('Successfully updated Buro data for user:', userNumber);
        return { success: true, message: 'Buro data processed successfully.' };
    } catch (error) {
        console.error('Error processing Buro data:', error);
        return { success: false, message: error.message };
    }
}

// async function processBuroData(userNumber) {
//     try {
//         console.log(`Processing Buro data for user: ${userNumber}`);

//         // 1. Get user data from DB
//         const userData = await findOrCreateBuro(userNumber); 
//         // userData => { Name, RFC, Birthday, HomeAddress, userRegimen, ... }

//         let regimen = 'PFAE';
//         if (userData.userRegimen && userData.userRegimen.includes('PM')) {
//           regimen = 'PM';
//           const razonSocial = await getUserRazon(userNumber) || "Razón social no disponible";
//           userData.razon = razonSocial;
//         }

//         // 2. Get the token
//         const token = await getBuroToken(regimen);
//         console.log(`Received token: ${token}`);

//         // 3. Get report from Buro
//         const reportResponse = await getBuroReport(token, userData);
//         console.log('Received Buro API response:', reportResponse);

//         // 4. Store the entire response in the DB
//         await updateBuro(userNumber, { Response: JSON.stringify(reportResponse) });

//         // 5. Check score if userRegimen is persona física
//         let valorScore = null;
//         if (reportResponse.scoreBuroCredito && reportResponse.scoreBuroCredito.length > 0) {
//             valorScore = parseInt(reportResponse.scoreBuroCredito[0].valorScore, 10);
//         }

//         // Por ejemplo, si userRegimen = "PFAE"
//         if (
//             (userData.userRegimen && userData.userRegimen.include("PFAE")) &&
//             valorScore !== null &&
//             valorScore < 550
//         ) {
//             // => Rechazar
//             await updateBuro(userNumber, { Rechazado: true, MotivoRechazo: "Score < 550" });
//             return { success: false, message: "Usuario rechazado por score < 550" };
//         }

//         // 6. Si no fue rechazado
//         console.log('Successfully updated Buro data for user:', userNumber);
//         return { success: true, message: 'Buro data processed successfully.' };
//     } catch (error) {
//         console.error('Error processing Buro data:', error);
//         return { success: false, message: error.message };
//     }
// }

module.exports = {
    processBuroData,
};
