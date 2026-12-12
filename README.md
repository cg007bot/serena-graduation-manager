# Graduação da Serena

Aplicação mobile-first para consulta de mesas e controlo simples de entradas.

## Estado actual
A primeira versão inclui consulta local, recepção, gestão local, dados iniciais e exportação CSV. Os dados ficam no IndexedDB do dispositivo. A sincronização Supabase multi-dispositivo e autenticação real ainda precisam de ser configuradas antes de uso operacional com vários dispositivos.

## Executar
```bash
npm install
npm run dev
```

## Publicar na Vercel
Importar este repositório na Vercel. Framework: Vite. Build command: `npm run build`. Output directory: `dist`.

## PWA e modo offline
A aplicação regista um Service Worker e guarda os recursos essenciais. Abrir uma primeira vez com Internet, aguardar o carregamento e instalar/adicionar ao ecrã inicial. Os dados de convidados são guardados localmente via IndexedDB.

## Atenção antes do evento
Para utilizar 2–3 dispositivos com lista partilhada e sincronização de presenças, configurar Supabase e implementar a sincronização autenticada. Nesta versão inicial, cada dispositivo mantém a sua própria cópia local. O código de demonstração da gestão não é segurança de produção; substituir por autenticação antes de expor a gestão publicamente.

## Dados iniciais
Os nomes foram carregados a partir da lista fornecida. Registos familiares permanecem como foram escritos. Padrinhos, Servos e o nome em falta na Mesa 8 permanecem pendentes de confirmação.

Última actualização técnica: correcção da estrutura JSX da recepção e confirmação do nome Serena na lista de convidados.
