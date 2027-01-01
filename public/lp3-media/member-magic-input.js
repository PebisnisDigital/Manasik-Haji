/** Only accept complete administrator-issued private links. Never navigate to user-supplied origins. */
export function parseMemberMagic(value) {
  try {
    const url = new URL(String(value).trim());
    if (!['https://autojualan.biz.id','https://hajji.digital'].includes(url.origin) ||
        url.username || url.password || !/^#token=[a-f0-9]{64}$/.test(url.hash) ||
        url.searchParams.getAll('access').length !== 1 ||
        url.searchParams.has('token')) return null;
    const mode = url.searchParams.get('access'), token = url.hash.slice(7);
    if (mode === 'contest' && url.pathname === '/akses-member.html')
      return {op:'contest-redeem',token,path:'/akses-member.html?access=contest'};
    if (mode === '1' && ['/member-area','/akses-member.html','/index.html'].includes(url.pathname))
      return {op:'redeem',token,path:'/member-area?access=1'};
    if (mode === 'resume' && ['/akses-member.html','/index.html'].includes(url.pathname)) {
      const contest = url.searchParams.get('tujuan') === 'affiliasi';
      return {op:'resume',token,path:'/akses-member.html?access=resume'+(contest?'&tujuan=affiliasi':''),contest};
    }
  } catch {}
  return null;
}
