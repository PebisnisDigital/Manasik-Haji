export const APP_ORIGIN = 'https://autojualan.biz.id';

// Keep existing sessions on the host that issued their cookie during migration.
export function appOrigin(host) {
 if (host === 'autojualan.biz.id') return APP_ORIGIN;
 if (host === 'hajji.digital') return 'https://hajji.digital';
 return null;
}

export function isAppPost(req) {
 const origin = appOrigin(req.headers.host);
 return req.method === 'POST' && origin !== null && req.headers.origin === origin
  && /^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '');
}
