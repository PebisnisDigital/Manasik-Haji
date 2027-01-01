import { timeoutSignal } from './requestTimeout.ts';

export type MissionStage = 'checking' | 'codes' | 'choose' | 'connect' | 'activate' | 'active' | 'complete' | 'recover' | 'unavailable';
export type MissionSnapshot = {
  stage: MissionStage;
  platform?: 'whatsapp' | 'threads' | 'instagram';
  codesReady: boolean;
  connected: boolean;
  campaignApproved: boolean;
  published: number;
  total: number;
  message?: string;
  renewable?: boolean;
};

type Platform = NonNullable<MissionSnapshot['platform']>;
type RecordData = Record<string, unknown>;
type Package = {
  destination: string;
  dispatch: string;
  total: number;
  published: number;
  cancelled: number;
  issues: number;
};

function object(value: unknown): value is RecordData {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function count(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}
function platformOf(value: unknown): Platform | undefined {
  return value === 'whatsapp' || value === 'threads' || value === 'instagram' ? value : undefined;
}
function packageOf(value: unknown): Package | undefined {
  if (!object(value)) return;
  const { destination, dispatch_state, total, published, cancelled, issues } = value;
  if (typeof destination !== 'string' || !['threads', 'status', 'wa_status', 'wa_group', 'instagram'].includes(destination)) return;
  if (typeof dispatch_state !== 'string' || !['approved', 'paused', 'unapproved'].includes(dispatch_state)) return;
  if (!count(total) || !count(published) || !count(cancelled) || published + cancelled > total) return;
  if (issues !== undefined && (!count(issues) || issues > total - published - cancelled)) return;
  return { destination, dispatch: dispatch_state, total, published, cancelled, issues: issues ?? 0 };
}
function unavailable(message = 'Status misi belum bisa diperiksa. Coba lagi.'): MissionSnapshot {
  return { stage: 'unavailable', codesReady: false, connected: false, campaignApproved: false, published: 0, total: 0, message };
}

/**
 * A mission is a read-only view of actual setup, connection, and publication status.
 * Never use NPC visits, local storage, or mission UI state to grant access or mutate a member.
 * The existing lobby access check remains the authority for unlocking the bonus game.
 */
export function deriveMemberMission(campaign: unknown, connection: unknown): MissionSnapshot {
  if (!object(campaign) || !object(connection) ||
      typeof campaign.affiliate_ready !== 'boolean' || !Array.isArray(campaign.packages) ||
      typeof connection.status !== 'string' || !['none', 'pending', 'processing', 'connected', 'disconnected', 'disconnecting'].includes(connection.status)) {
    return unavailable();
  }

  const packages: Package[] = [];
  for (const raw of campaign.packages) {
    const item = packageOf(raw);
    if (!item) return unavailable();
    packages.push(item);
  }

  const status = connection.status;
  const platform = platformOf(connection.platform);
  if ((status !== 'none' && !platform) || (connection.platform != null && !platform)) return unavailable();
  if (status === 'connected' && (typeof connection.accountId !== 'string' || !connection.accountId.trim())) return unavailable();

  const connected = status === 'connected' && connection.disconnectRequested !== true;
  const matching = platform ? packages.filter(p => platform === 'instagram' ? p.destination === 'instagram' : platform === 'threads'
    ? p.destination === 'threads' : p.destination === 'wa_status' || p.destination === 'status') : [];
  const approved = matching.filter(p => p.dispatch === 'approved' && p.total > 0 && p.cancelled < p.total);
  // Keep the currently selected destination's counts, including stopped campaigns.
  // Unselected/legacy-group packages must not be presented as this member's current promotion.
  const published = matching.reduce((a, b) => a + b.published, 0);
  const total = matching.reduce((a, b) => a + b.total, 0);
  if (!Number.isSafeInteger(published) || !Number.isSafeInteger(total)) return unavailable();

  const base = { ...(platform && { platform }), codesReady: campaign.affiliate_ready, connected,
    campaignApproved: connected && approved.length > 0, published, total };
  const result = (stage: MissionStage, message?: string): MissionSnapshot => ({ ...base, stage, ...(message && { message }) });

  if (status === 'disconnecting' || connection.disconnectRequested === true) {
    return result('recover', 'Pelepasan koneksi sedang diproses. Periksa status Autojualan sebelum menyambungkan akun lagi.');
  }
  if (status === 'disconnected') {
    return result('recover', platform === 'whatsapp'
      ? 'WhatsApp terputus. Sambungkan kembali akun yang sama.'
      : platform === 'instagram' ? 'Instagram terputus. Sambungkan kembali akun yang sama.' : 'Threads terputus. Periksa koneksi akun di menu Autojualan.');
  }

  if (connected && campaign.renewal_available === true && packages.length && matching.length) {
    return {...result('complete', 'Paket sudah selesai. Aktifkan ulang untuk 30 hari berikutnya.'), renewable:true};
  }
  if (base.campaignApproved) {
    // A completed delivery total must not hide an unfinished or cancelled package.
    if (total > 0 && published === total && matching.every(p => p.dispatch === 'approved')) {
      return result('complete', 'Seluruh konten pada paket ini telah terbit.');
    }
    if (matching.some(p => p.issues > 0)) {
      return result('active', 'Autojualan aktif. Ada konten yang perlu diperiksa di menu Autojualan.');
    }
    return result('active', 'Autojualan sudah aktif. Pantau progres konten Anda.');
  }
  if (status === 'pending' || status === 'processing') {
    return result('connect', status === 'processing'
      ? 'Koneksi sedang diperiksa. Tunggu sebentar lalu cek kembali.'
      : platform === 'whatsapp'
        ? 'Selesaikan pindai QR pada perangkat WhatsApp yang ditautkan.'
        : platform === 'instagram' ? 'Selesaikan pemberian izin di Instagram, lalu cek kembali koneksi.' : 'Selesaikan pemberian izin di Threads, lalu cek kembali koneksi.');
  }
  // An existing non-active package can block a new campaign. Never invite a
  // replacement activation if an existing package would make it a duplicate.
  if (packages.length) {
    return result('recover', 'Ada paket Autojualan yang belum aktif atau sudah dihentikan. Periksa paket terlebih dahulu agar jadwal tidak ganda.');
  }
  if (!base.codesReady) {
    return result('codes', 'Siapkan kode affiliate dan kode kupon terlebih dahulu.');
  }
  if (connected) {
    if (campaign.enabled === false) return result('recover', 'Aktivasi Autojualan belum tersedia. Coba lagi nanti atau hubungi admin.');
    return result('activate', 'Akun terhubung. Periksa jadwal dan beri izin sebelum mengaktifkan Autojualan.');
  }
  if (platform) return result('connect', 'Selesaikan koneksi akun promosi.');
  return result('choose', 'Pilih WhatsApp Status, Threads, atau Instagram untuk kolam Anda.');
}

class ReadFailure extends Error {
  constructor(readonly status: number) { super('Mission status unavailable'); }
}
async function read(fetcher: typeof fetch, action: 'auto-status' | 'status'): Promise<unknown> {
  const response = await fetcher('/api/threads?action=' + action, {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
    // Status includes a provider lookup as well as a database read.
    signal: timeoutSignal(action === 'status' ? 20000 : 10000),
  });
  if (!response.ok) throw new ReadFailure(response.status);
  return response.json();
}

export async function loadMemberMission(fetcher: typeof fetch = fetch): Promise<MissionSnapshot> {
  try {
    const [campaign, connection] = await Promise.all([read(fetcher, 'auto-status'), read(fetcher, 'status')]);
    return deriveMemberMission(campaign, connection);
  } catch (error) {
    if (error instanceof ReadFailure && [401, 403].includes(error.status)) {
      return unavailable('Sesi belum terverifikasi. Masuk kembali dengan Magic Link pribadi.');
    }
    return unavailable();
  }
}
