import './style.css';
import {initMemberInstall, mountMemberInstallNotice, openMemberInstall} from './install.ts';
initMemberInstall();
import {mountPushNotice,openPushSettings} from './push.ts';
import {registerInstalledMember} from '../publicApp.ts';
import { parseCityAccess, checkCityAccess } from '../cityMemberAccess.ts';
import { setLibraryDownloads } from '../cityLibraryDownload.ts';
import { requestProfile, renderProfile, showRegistration, type Profile } from './profile.ts';
import {
  affiliate,
  request,
  esc,
  money,
  icon,
  modal,
  close,
  toast,
  errorText,
  upgrade,
  locked,
  sheet,
  type State,
  type Session,
} from './shared.ts';
import { mountContestUpgradeFollowup } from '../contestUpgradeFollowup.ts';

const tabs = {
  home: 'Home',
  kelas: 'Kelas AI',
  ebook: 'Ebook Bisnis',
  game: 'Game',
  profile: 'Profile',
} as const;
const views: Record<string, string> = {
  affiliate: 'link',
  commission: 'komisi',
  kelas: 'kelas',
  game: 'game',
  ebook: 'ebook',
  profile: 'profile',
  home: 'home',
  link: 'link',
  jaringan: 'jaringan',
  komisi: 'komisi',
  rekening: 'rekening',
  cairkan: 'komisi',
  notifikasi: 'notifikasi',
};
const channels = { bank: 'Bank Konten', whatsapp: 'WhatsApp', threads: 'Threads', instagram: 'Instagram' };
const root = document.getElementById('area')!;
let data: State,
  main: HTMLElement,
  version = 0,
  missionVersion = 0;
let reminder = false;
let social: ReturnType<typeof import('../memberThreads.ts').threadsContent> | undefined;
const original = new URL(location.href);
const target = (key: string) => (Object.hasOwn(views, key) ? views[key] : null);
const initial = target(original.hash.slice(1)) || target(original.searchParams.get('view') ?? '') || 'home';
const activation = original.searchParams.get('aktivasi');
const legacyToken = /^#token=([a-f0-9]{64})$/.exec(original.hash)?.[1];
history.replaceState(null, '', location.pathname + (initial === 'home' ? '' : '#' + initial));

let profileLoad: Promise<Profile | undefined>;
function greeting(displayName: string) {
  const name = displayName.trim() || 'Member';
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => Array.from(s)[0])
    .join('')
    .toUpperCase();
  root.querySelector('.who')!.innerHTML =
    `<span class="avatar">${esc(initials)}</span><strong>Halo, ${esc(name.split(/\s+/)[0])}!</strong>`;
}
function header(session: Session) {
  const brand = session.paid ? 'AUTOJUALAN' : 'Kontes 50Juta';
  const logo = session.paid ? '<img src="/pwa-icon-192.png" alt="">' : '';
  root.innerHTML = `<aside><a class="word" href="#home" aria-label="${brand} beranda">${logo}${brand}</a>
 <nav aria-label="Menu member">${(Object.keys(tabs) as (keyof typeof tabs)[]).map((k) => `<a href="#${k}">${icon(k)}<span>${tabs[k]}</span></a>`).join('')}</nav></aside>
 <div class="workspace"><header><a class="who" href="#profile"></a><span id="rate"></span><a class="notify" href="#notifikasi" aria-label="Notifikasi pencairan">${icon('bell')}</a></header>
 <p id="offline" role="status" hidden>Kamu sedang offline. Periksa koneksi sebelum melanjutkan.</p>
 <main tabindex="-1"></main></div>`;
  greeting(session.name);
  main = root.querySelector('main')!;
  mountMemberInstallNotice(main);
  const installHost = main;
  void registerInstalledMember(installHost).catch(() => {}).then(() => {
    if (installHost.isConnected) mountPushNotice(installHost);
  });
  const nav = root.querySelector('nav')!;
  new ResizeObserver(() => root.style.setProperty('--nav-height', nav.offsetHeight + 'px')).observe(nav);
  offline();
}
function offline() {
  const node = document.getElementById('offline');
  if (node) node.hidden = navigator.onLine;
}
window.addEventListener('offline', offline);
window.addEventListener('online', offline);
function status() {
  const { a, session } = data;
  document.getElementById('rate')!.textContent =
    (session.paid ? 'AUTOJUALAN' : 'Affiliate') +
    (a.commission_percent == null ? '' : ' ' + a.commission_percent + '%');
  const bell = root.querySelector('.notify')!;
  const unread = a.payout_inbox?.unread ?? 0;
  bell.classList.toggle('unread', unread > 0);
  bell.setAttribute('aria-label', 'Notifikasi pencairan' + (unread ? ' · ' + unread + ' baru' : ''));
}
function membership() {
  return data.session.paid
    ? `<div class="primary verified">${icon('active')}Member aktif</div>`
    : upgrade(data.session);
}
function home() {
  const { a, session } = data;
  main.innerHTML = `<div class="columns"><section class="left">
 <div class="balance ${money(a.wallet?.available).length > 10 ? 'long' : ''}"><div class="swoop"></div><div class="rings"></div>
 <h1>Saldo komisi</h1><strong>${money(a.wallet?.available)}</strong></div>
 ${a.wallet ? '' : '<button data-action="retry">Saldo belum tersedia · Coba lagi</button>'}
 <div class="quick"><a href="#link">${icon('link')}Link Affiliasi</a><a href="#jaringan">${icon('network')}Jaringan</a><a href="#komisi">${icon('coins')}Komisi</a></div>
 </section><section class="services"><h2>AutoJualan</h2><div class="rows">
 ${Object.entries(channels)
   .map(
     ([
       k,
       v,
     ]) => `<button class="row" data-action="${k}"><i class="app ${k}">${k === 'bank' ? icon('bank') : `<img src="/area/${k}.svg" alt="">`}</i><span>${v}</span>
 <b class="chip">${k === 'bank' ? 'Buka' : !session.paid ? icon('lock') + 'Terkunci' : 'Memeriksa…'}</b>${icon('next')}</button>`,
   )
   .join('')}
 </div>${membership()}</section></div>`;
  if (session.paid) void refreshChannels();
}
async function refreshChannels() {
  const n = ++missionVersion;
  const { loadMemberMission } = await import('../memberMissionState.ts');
  const state = await loadMemberMission();
  if (n !== missionVersion) return;
  for (const k of ['whatsapp', 'threads', 'instagram']) {
    const chip = main.querySelector<HTMLElement>(`[data-action="${k}"] .chip`);
    if (!chip) continue;
    const current = state.platform === k,
      ok = current && state.connected;
    chip.classList.toggle('ok', ok);
    chip.innerHTML =
      state.stage === 'unavailable'
        ? 'Coba lagi'
        : ok
          ? icon('check') + 'Terhubung'
          : current
            ? 'Cek koneksi'
            : state.platform
              ? 'Lihat opsi'
              : 'Hubungkan';
  }
}
async function navigate(focus = true) {
  const n = ++version;
  ++missionVersion;
  document.getElementById('toast')!.hidden = true;
  close();
  const page = target(location.hash.slice(1)) || 'home';
  const tab = Object.hasOwn(tabs, page) ? page : 'home';
  for (const a of root.querySelectorAll('nav a')) {
    if (a.getAttribute('href') === '#' + tab) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  document.title = tabs[tab as keyof typeof tabs] + ' · AUTOJUALAN';
  main.innerHTML = '<p role="status">Memuat…</p>';
  if (focus) {
    main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  const container = document.createElement('section');
  try {
    if (page === 'home') home();
    else if (page === 'profile') {
      const profile = await profileLoad;
      if (n !== version) return;
      main.replaceChildren(container);
      renderProfile(container, data.session, membership(), profile, (saved) => {
        profileLoad = Promise.resolve(saved);
        greeting(saved.display_name);
      });
    } else {
      const feature = ['kelas', 'ebook', 'game'].includes(page)
        ? await import('./bonus.ts')
        : await import('./business.ts');
      if (n !== version) return;
      main.replaceChildren(container);
      await feature.show(container, page, data);
    }
  } catch (e) {
    if (n === version)
      main.innerHTML = `<p role="alert">${esc(errorText(e))}</p><button data-action="retry">Coba lagi</button>`;
  }
}
async function openFeature(id: string) {
  const { session } = data;
  if (id === 'retry') {
    location.reload();
    return;
  }
  if (id === 'push-settings') { openPushSettings(); return; }
  if (id === 'install-app') {
    await openMemberInstall();
    return;
  }
  if (id === 'identity') {
    showRegistration(session);
    return;
  }
  if (id === 'settings') {
    const el = modal(
      'Pengaturan',
      '<button class="later" data-action="notifikasi">Notifikasi pencairan</button>',
    );
    if (!session.paid) {
      const { mountContestTransfer } = await import('../contestTransfer.ts');
      mountContestTransfer(el);
    }
    if (session.paid) {
      const { memberHelp } = await import('../memberHelp.ts');
      const b = document.createElement('button');
      b.className = 'later';
      b.textContent = 'Bantuan & ganti HP';
      b.onclick = () => {
        close();
        memberHelp(true, () => {})('access');
      };
      el.append(b);
      const group = document.createElement('button');
      group.textContent = 'Grup WhatsApp';
      group.className = 'later';
      el.append(group);
      group.onclick = async () => {
        const { supportContent } = await import('../memberSupport.ts');
        const s = supportContent();
        modal('Grup WhatsApp', '', s.clear).append(s.body);
        void s.refresh();
      };
    }
    return;
  }
  if (Object.hasOwn(channels, id)) {
    const key = id as keyof typeof channels;
    if (key === 'bank') {
      location.assign('/bankkonten');
      return;
    }
    if (!session.paid) {
      locked(session, channels[key]);
      return;
    }
    const { threadsContent } = await import('../memberThreads.ts');
    const tool = (social ??= threadsContent());
    const host = modal(
      channels[key],
      '<p>Hubungkan satu akun. Jadwal posting memerlukan persetujuan terpisah.</p>',
      () => {
        tool.clear();
        void refreshChannels();
      },
    );
    host.append(tool.body);
    tool.setPreferredPlatform(key);
    await tool.refresh();
    return;
  }
  if (target(id)) {
    close();
    location.hash = id;
  }
}
function dispatch(e: MouseEvent) {
  const btn = (e.target as Element).closest<HTMLElement>('[data-action]');
  if (btn) void openFeature(btn.dataset.action!).catch(() => toast('Fitur belum dapat dimuat. Coba lagi.'));
}
root.addEventListener('click', dispatch);
sheet.addEventListener('click', dispatch);
async function boot() {
  if (legacyToken && original.searchParams.get('legacy') === 'affiliate') {
    location.replace(
      '/member-area?access=1' + (initial === 'home' ? '' : '&view=' + initial) + '#token=' + legacyToken,
    );
    return;
  }
  try {
    const d = await request('/api/registration');
    const access = parseCityAccess(d);
    setLibraryDownloads(access.status === 'approved' ? d.libraryDownloads : null);
    if (access.status === 'unavailable') throw Error('Sesi belum bisa diperiksa.');
    if (access.status !== 'approved' && access.status !== 'affiliate_only') {
      location.replace('/member-area?access=1');
      return;
    }
    const session: Session = {
      paid: access.status === 'approved',
      id: access.member.id,
      name: d.registration.name || '',
      email: d.registration.email,
      phone: d.registration.phone,
      pending: ['pending', 'reported'].includes(d.registration.status) && !d.registration.checkout_expired,
    };
    header(session);
    // Optional profile data should never block the wallet, game or login.
    profileLoad = requestProfile(session.id)
      .then((profile) => {
        if (profile.display_name) greeting(profile.display_name);
        return profile;
      })
      .catch(() => undefined);
    main.innerHTML = '<div class="balance" role="status">Memuat saldo komisi…</div>';
    data = { session, a: await affiliate(session.id) };
    session.name ||= data.a.member_name;
    status();
    if (!session.paid && !reminder) {
      document.body.classList.add('contestAffiliateDashboard');
      mountContestUpgradeFollowup(session.id);
      reminder = true;
    }
    window.addEventListener('hashchange', () => void navigate());
    let checkingAccess=false;
    async function refreshMemberAccess(quiet=false){
      if(document.hidden||checkingAccess)return;
      checkingAccess=true;
      try{
        const current=await checkCityAccess();
        if(current.status==='unavailable'){
          if(!quiet)toast('Sesi belum bisa diperiksa. Cek koneksi.');
          return;
        }
        if(current.status!==access.status||!('member' in current)||session.id!==current.member.id)location.reload();
      }finally{checkingAccess=false;}
    }
    document.addEventListener('visibilitychange',()=>void refreshMemberAccess());
    window.addEventListener('pageshow',event=>{if(event.persisted)void refreshMemberAccess();});
    if(!session.paid)window.setInterval(()=>void refreshMemberAccess(true),60000);
    await navigate(false);
    if (activation && ['1', 'threads', 'whatsapp', 'instagram'].includes(activation) && session.paid)
      await openFeature(['whatsapp', 'threads', 'instagram'].includes(activation) ? activation : 'threads');
  } catch (e) {
    root.innerHTML = `<section class="waiting"><p role="alert">${esc(errorText(e))}</p><button class="primary" data-action="retry">Coba lagi</button><a class="later" href="/member-area?access=1">Periksa sesi</a></section>`;
  }
}
if (
  import.meta.env.PROD &&
  location.pathname === '/member-area' &&
  'serviceWorker' in navigator &&
  location.protocol === 'https:'
)
  void navigator.serviceWorker.register('/sw.js').catch(() => {});
void boot();
