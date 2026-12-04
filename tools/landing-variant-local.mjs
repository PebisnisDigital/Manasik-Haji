import { readFile } from 'node:fs/promises';
import path from 'node:path';

export function isLandingVariant(pathname, version) {
  const name = pathname.toLowerCase().replace(/\/$/, '');
  return name === '/lp' + version || name === '/landing-v' + version + '.html';
}

export function landingVariantLocal(version) {
  function install(server, directory) {
    server.middlewares.use(async (req, res, next) => {
      const url = new URL(req.url || '/', 'http://localhost');
      if (!isLandingVariant(url.pathname, version)) return next();
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { Allow: 'GET, HEAD' }).end();
        return;
      }
      if (url.pathname.endsWith('/')) {
        res.writeHead(308, { Location: url.pathname.slice(0, -1) + url.search }).end();
        return;
      }
      try {
        const page = await readFile(path.join(directory, 'landing-v' + version + '.html'));
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow',
          'X-Content-Type-Options': 'nosniff',
        }).end(req.method === 'HEAD' ? undefined : page);
      } catch (error) {
        next(error);
      }
    });
  }

  return {
    name: 'landing-variant-' + version,
    configureServer(server) {
      install(server, server.config.publicDir);
    },
    configurePreviewServer(server) {
      install(server, path.resolve(server.config.root, server.config.build.outDir));
    },
  };
}
