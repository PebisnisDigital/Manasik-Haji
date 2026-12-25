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

// Only new, server-issued links go through here. Legacy sessions without a token
// must stay on the issuing host. Local/preview pages never export their tokens.
export function memberAccessUrl(href, resume = false, pageOrigin = APP_ORIGIN) {
 const live = pageOrigin === APP_ORIGIN || pageOrigin === appOrigin('hajji.digital');
 const origin = live ? APP_ORIGIN : pageOrigin;
 const input = new URL(href, origin);
 const mode = resume ? 'resume' : '1';
 if ((input.origin !== origin && !(live && input.origin === appOrigin('hajji.digital'))) ||
     input.username || input.password || !['/index.html','/akses-member.html',...(!resume?['/member-area']:[])].includes(input.pathname) ||
     input.searchParams.getAll('access').length !== 1 || input.searchParams.get('access') !== mode ||
     !/^#token=[a-f0-9]{64}$/.test(input.hash)) throw Error('Tautan akses tidak valid.');
 const direct = live&&!resume;
 const url = new URL(direct?'/member-area':'/akses-member.html', origin);
 url.searchParams.set('access', mode);
 if (!resume&&!direct) url.searchParams.set('tujuan','autojualan');
 url.hash = input.hash;
 return url;
}
