import { readFile } from 'node:fs/promises';
import path from 'node:path';
import middleware from '../middleware.js';

// Vite doesn't execute Vercel routing. Serve the public document verbatim so Vite's
// SPA fallback, HMR client and the game's branding transform cannot change the page.
export function landingV2Local() {
  function install(server, directory) {
    const isolated = server.config.mode === 'lp2';
    server.middlewares.use(async (req, res, next) => {
      try {
        const url = new URL(req.url || '/', 'http://localhost');
        const route = url.pathname.toLowerCase();
        if (route === '/lp2-media/checkout.js' && server.config.command === 'serve' && !server.config.isPreview && 'moduleGraph' in server) {
          req.url = '/src/lp2Checkout.js';
          return next();
        }
        if (isolated && /^\/api(?:\/|$)/i.test(route)) {
          res.writeHead(404).end();
          return;
        }
        if (isolated) {
          // Review the same anonymous edge decisions without forwarding a member
          // cookie or contacting a production verification service.
          const decision = await middleware(new Request(url));
          if (!decision.headers.has('x-middleware-next')) {
            const location = decision.headers.get('location');
            const headers = Object.fromEntries(decision.headers);
            if (location) {
              const target = new URL(location);
              headers.location = target.pathname + target.search;
            }
            res.writeHead(decision.status, headers).end();
            return;
          }
        }
        const oldReferral = route === '/index.html' && url.searchParams.get('ref')?.toLowerCase() === 'lp2';
        if (route === '/lp2/' || oldReferral) {
          if (oldReferral) url.searchParams.delete('ref');
          res.writeHead(307, { Location: '/lp2' + url.search }).end();
          return;
        }
        if (route !== '/lp2' && route !== '/landing-v2.html') return next();
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.writeHead(405, { Allow: 'GET, HEAD' }).end();
          return;
        }
        const page = await readFile(path.join(directory, 'landing-v2.html'));
        res
          .writeHead(200, {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'private, no-store',
            'X-Robots-Tag': 'noindex, nofollow',
            'X-Content-Type-Options': 'nosniff',
          })
          .end(req.method === 'HEAD' ? undefined : page);
      } catch (error) {
        next(error);
      }
    });
  }
  return {
    name: 'landing-v2-local',
    configureServer(server) {
      install(server, server.config.publicDir);
    },
    configurePreviewServer(server) {
      install(server, path.resolve(server.config.root, server.config.build.outDir));
    },
  };
}
