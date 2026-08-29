const fs = require('fs');
const path = require('path');

const BACKEND_URL = process.env.BACKEND_URL || '';

const appJs = path.join(__dirname, 'js', 'app.js');
let code = fs.readFileSync(appJs, 'utf-8');
code = code.replaceAll("window.__BACKEND_URL__ || ''", JSON.stringify(BACKEND_URL));
fs.writeFileSync(appJs, code);

console.log(`Chatbot build: BACKEND_URL=${BACKEND_URL || '(relative)'}`);
