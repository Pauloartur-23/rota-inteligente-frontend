# Rota Inteligente – Frontend

Interface do protótipo do Hackathon de São Francisco do Sul (SC): fila online por cotas para os caminhões do porto.
*"O caminhão não espera na estrada. Espera onde está e sai na hora certa."*

Vue 3 + Vite + Tailwind 4 + MapLibre/deck.gl, com caminhões 3D (`public/models/caminhao-low-poly.glb`) e animações GSAP.
A API fica em [HackSFS/rota-inteligente-backend](https://github.com/HackSFS/rota-inteligente-backend).

## Rodar
Suba primeiro o backend (porta 3001; veja o README dele). Depois:
```bash
npm install
npm run dev        # http://localhost:5173 (o Vite repassa /api e /socket.io para localhost:3001)
```

## Telas de acesso (sem design ainda)
- `/cadastro`: cliente, transportadora, terminal ou pátio de triagem pede cadastro
- `/login`: entra com o login e a senha recebidos por email
- `/admin`: o porto aprova ou recusa os pedidos
- `/transportadora`: área da transportadora (início com alertas, próximas saídas e gráficos; importações e exportações com detalhes, motorista e planilha; motoristas; operadores com registro de atividades; transportes com os caminhões e a frota; clientes com viagens e toneladas de cada um; perfil). O operador também entra, só para ver e atribuir motoristas
- Menu da bolinha de usuário: Perfil, Configurações (trocar senha) e Sair
- `/conta`: dados de quem está logado e botão de sair

## Documentos
- `DESIGN.md`: tema (seguindo a Uber), tokens e layout
- `docs/PROMPT.md`: especificação completa do hackathon
- `CONTEXTO.md`: histórico e decisões técnicas
- Os dados que cada perfil vai ver estão no `DADOS-POR-PERFIL.md` do backend

## Deploy na Vercel
O `vercel.json` já faz o build do Vite, repassa `/api` para o backend no Render e devolve o `index.html` nas rotas do Vue.
- Vercel > **Add New > Project** > este repositório (branch `dev`). Framework: Vite (detectado).
- Variável de ambiente: `VITE_SOCKET_URL` = endereço do backend no Render (ex.: `https://rota-inteligente-backend.onrender.com`). O tempo real conecta direto nele, porque a Vercel não repassa WebSocket.
- Se o serviço no Render ficar com outro endereço, troque o destino de `/api` no `vercel.json`.
