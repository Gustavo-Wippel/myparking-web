import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Onde a API do repositório myparking-api escuta no dev.
const API = 'http://localhost:8080';

// Os prefixos da API (P1 do plano 004). O navegador fala só com a 5173: estes caminhos o Vite repassa
// para o Spring Boot, e o resto é o front. Assim o cookie da Sessão e o XSRF-TOKEN são da mesma origem
// das telas, e a API não precisa de CORS (ADR 0017). Uma rota nova da API com outro prefixo entra aqui.
const API_PATHS = ['/auth', '/platform', '/units', '/stays', '/users', '/vehicle-catalog'];

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Se a 5173 estiver ocupada, falha em vez de subir em outra porta: os links dos e-mails da API
    // (front-url no application-dev.yaml) apontam para a 5173.
    strictPort: true,
    proxy: Object.fromEntries(API_PATHS.map((path) => [path, { target: API }])),
  },
});
