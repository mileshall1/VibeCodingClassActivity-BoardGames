import serverModule from '../server.cjs';

// Vercel keeps each WebSocket on this instance; Redis shares rooms across instances.
const application = serverModule.createGameServer({
  requireRedis: true,
  socketPaths: ['/socket', '/api/socket']
});

export default application.server;
