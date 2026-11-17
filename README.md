# Rota Inteligente – Porto de São Francisco do Sul

Protótipo do Hackathon de São Francisco do Sul (SC): fila online por cotas para caminhões do porto.
*"O caminhão não espera na estrada. Espera onde está e sai na hora certa."*

## Comece por aqui
1. **[CONTEXTO.md](CONTEXTO.md)**: o que já foi feito, o que falta (em ordem), decisões técnicas e armadilhas.
2. **[docs/PROMPT.md](docs/PROMPT.md)**: especificação completa do sistema.

## Rodar
```bash
npm install --fetch-retries=5
cp backend/.env.example backend/.env   # opcional: TOMTOM_API_KEY
npm run seed
npm run dev
```
> O backend e o frontend ainda estão em construção (veja "Falta fazer" no CONTEXTO.md); `seed` e `dev` só funcionam depois dessas etapas.
