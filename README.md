
# Chatbot Mako API

Backend del chatbot Mako

 
## 🚀 Características Principales

  

- Integración con LLMs para procesamiento de lenguaje natural

- Manejo de documentos (PDF, CSV, Excel)

- Integración con Google Sheets

- Comunicación en tiempo real con WebSockets

- Soporte para bases de datos MySQL

- Sistema de envío de correos electrónicos

  

## 📋 Prerrequisitos

  

- Node.js (18.x o superior)

- npm o pnpm

- MySQL    

## 🔧 Instalación
1. Clonar el repositorio:

```bash
git  clone [URL_DEL_REPOSITORIO]

cd  BackendMako 
```
  2.  Instalar dependencias:
```bash
npm  install  # o si usas pnpm 
```
3.  Configurar variables de entorno:
    -   Copia el archivo  `.env.example`  a  `.env`
    -   Completa las variables de entorno necesarias


## 🔧 Uso
```bash
npm run dev
#o 
npm run start
```
## 📱 Configuración de Meta
Una vez que esta corriendo el servidor en el puerto 9090, con la extensión de VSCode Remote-Tunnel o alguna alternativa como cloudflared tunne , habilita el puerto del servidor (9090) para ser una dirección externa (Fordwared address): 
![Configuracion de VS Code para mostrar el puerto en internet](https://raw.githubusercontent.com/miguelmhz/imgs/refs/heads/main/Fordwared_Port.png)
Asegúrate de mostrar publico el puerto cambiando la configuración de visibilidad. 

 - Copiar el url que se genera del tunnel (Forwarded Address).
 - Ir a http://developers.facebook.com e iniciar sesión con las credenciales del proyecto.  
 - Selecciona testing-dev como proyecto. 
 - Ir a la sección de Webhooks y en suscription, agregar la Forwarded Address de VSCode, dejando la parte final "/webhook"

![WebHook suscripción ](https://raw.githubusercontent.com/miguelmhz/imgs/refs/heads/main/suscription_webhook.png)

En el apartado de Token de verificación, se coloca la variable de entorno de WEBHOOK_TOKEN. 
Dar clic en Verificar y guardar. 