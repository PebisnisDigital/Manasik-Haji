import {
  affiliate,
  copy,
  esc,
  errorText,
  icon,
  links,
  money,
  request,
  row,
  sub,
  toast,
  type State,
} from './shared.ts';
import { ADMIN_WHATSAPP } from '../registrationHandoff.ts';
import { mountDirectReferrals } from '../directReferrals.ts';
import { createPayoutInbox } from '../payoutInbox.ts';
import { showPayoutProof } from '../payoutProof.ts';
import { promoChannels, promoTexts, type PromoChannel } from '../affiliatePromotions.ts';
import { personalCode, type CodeStatus } from '../autoCodeSetup.ts';

const support = `<a class="later" target="_blank" rel="noopener noreferrer" href="https://wa.me/${ADMIN_WHATSAPP}">Hubungi admin</a>`;
const bankInputs = (
  bank = '',
  holder = '',
) => `<label>Bank<input name="bank" minlength="2" maxlength="40" required autocomplete="off" value="${esc(bank)}" placeholder="Contoh BRI"></label>
<label>Nomor rekening<input name="account" inputmode="numeric" pattern="[0-9]{5,30}" maxlength="30" autocomplete="off" required placeholder="5–30 digit"></label>
<label>Atas nama<input name="holder" required minlength="2" maxlength="80" autocomplete="off" value="${esc(holder)}" placeholder="Nama pemilik rekening"></label>`;
const submit = (label: string) =>
  `<button type="submit" class="primary">${label}</button><div role="status"></div>`;
function bind(form: HTMLFormElement, run: (fields: Record<string, string>) => Promise<void>) {
  form.onsubmit = async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button[type=submit]') as HTMLButtonElement;
    if (btn.disabled) return;
    const msg = form.querySelector<HTMLElement>('[role=status]')!;
    const fields = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v).trim()]));
    btn.disabled = true;
    msg.textContent = 'Memproses…';
    try {
      await run(fields);
      msg.textContent = '';
    } catch (error) {
      msg.textContent = errorText(error);
    } finally {
      btn.disabled = false;
    }
  };
}
async function codes(host: HTMLElement, state: State) {
  const { session, a } = state;
  const { sale, coupon, contest } = links(a);
  host.innerHTML =
    sub('Link Affiliasi') +
    `<div class="box"><h2>Link jualan</h2><p>${esc(sale) || 'Lengkapi kode dan pilih kupon induk aktif untuk membagikan link.'}</p>
 ${sale ? '<button class="primary" id="share">Salin link</button>' : ''}
 ${session.paid && contest ? '<button class="later" id="invite">Salin link Kontes 50 Juta</button>' : ''}</div><div id="forms" role="status">Memeriksa aturan kode…</div>`;
  const share = host.querySelector<HTMLButtonElement>('#share');
  if (share) share.onclick = () => void copy(sale);
  const invite = host.querySelector<HTMLButtonElement>('#invite');
  if (invite) invite.onclick = () => void copy(contest);
  const forms = host.querySelector<HTMLElement>('#forms')!;
  if (!a.eligible || !a.enabled || a.commission_percent == null) {
    forms.innerHTML = '<p>Program affiliate belum aktif untuk akun ini.</p>' + support;
    return;
  }
  const locks: CodeStatus = session.paid ? await request('/api/threads?action=auto-status', {}) : {};
  forms.replaceChildren();
  for (const kind of ['affiliate', 'coupon']) {
    const isCoupon = kind === 'coupon',
      label = isCoupon ? 'Kode kupon' : 'Kode affiliate';
    const old = isCoupon ? (a.coupon_code ?? a.code) : a.code;
    const after = Date.parse((isCoupon ? locks.coupon_edit_after : locks.code_edit_after) ?? '');
    const reason = locks.codes_locked
      ? 'Kode terkunci selama jadwal masih aktif.'
      : after > Date.now()
        ? 'Bisa diubah pada ' + new Date(after).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) + ' WIB.'
        : '';
    const form = document.createElement('form');
    form.className = 'box';
    form.innerHTML = `<label>${label}<input name="code" value="${esc(personalCode(old) ? old : '')}" required minlength="3" maxlength="30" autocapitalize="characters" placeholder="3–30 huruf, angka, tanda hubung"></label>
   ${isCoupon ? `<label>Kupon induk<select name="parent_coupon_code" required><option value="">Pilih kupon aktif</option>${(a.parent_coupons ?? []).map((p) => `<option value="${esc(p.code)}" ${p.code === a.parent_coupon_code ? 'selected' : ''}>${esc(p.code)} · ${money(p.discount)}</option>`).join('')}</select></label>` : ''}
   <small>${reason || 'Setelah disimpan, kode terkunci selama 30 hari.'}</small>
   ${reason ? '' : submit('Simpan ' + label.toLowerCase())}`;
    if (reason) {
      for (const input of form.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input,select'))
        input.disabled = true;
    } else
      bind(form, async (fields) => {
        const code = fields.code.toUpperCase();
        if (
          !personalCode(code) ||
          ['MEMBER-AREA', 'AFFILIASI', 'UJI-KOTA', 'KONTES50JUTA', 'PANDUAN50JUTA'].includes(code)
        )
          throw Error('Kode tidak valid atau dicadangkan. Pilih kode lain.');
        if (!confirm('Simpan ' + label.toLowerCase() + ' ' + code + '? Kode akan terkunci selama 30 hari.'))
          return;
        state.a = await affiliate(session.id, 'affiliate-save', { ...fields, kind, code });
        if (host.isConnected) {
          await codes(host, state);
          toast('Kode tersimpan.');
        }
      });
    forms.append(form);
  }
  if (coupon) {
    const b = document.createElement('button');
    b.className = 'later';
    b.textContent = 'Salin kupon ' + coupon;
    b.onclick = () => void copy(coupon);
    forms.append(b);
  }
  promotionSamples(host, state);
}
function bankForm(host: HTMLElement, state: State) {
  const { session, a } = state;
  const bank = a.bank_profile ?? null;
  const can = a.can_save_bank === true;
  host.innerHTML =
    sub('Atur rekening') +
    `<section class="box"><p>${bank ? esc(bank.bank + ' · ' + bank.masked_account + ' · ' + bank.holder) : a.bank_profile_saved ? 'Rekening tersimpan.' : 'Belum ada rekening tersimpan.'}</p>
 ${can ? `<form>${bankInputs(bank?.bank, bank?.holder)}${submit('Simpan')}</form>` : ''}
 ${!can ? '<p>Akun affiliate belum aktif.</p>' + support : '<p>Komisi ditransfer oleh admin ke rekening yang Anda simpan.</p>'}</section><a class="later" href="#komisi">Lihat komisi</a>`;
  if (can)
    bind(host.querySelector('form')!, async (fields) => {
      if (fields.bank.length < 2 || fields.holder.length < 2)
        throw Error('Periksa bank dan nama pemilik rekening.');
      if ((bank || a.bank_profile_saved) && !confirm('Ganti rekening tujuan pembayaran komisi yang tersimpan?')) return;
      const next = await affiliate(session.id, 'affiliate-bank-save', fields);
      if (!next.bank_profile_saved && !next.bank_profile)
        throw Error('Penyimpanan belum terkonfirmasi. Coba lagi.');
      state.a = next;
      if (host.isConnected) {
        bankForm(host, state);
        toast('Rekening tersimpan.');
      }
    });
}
function commission(host: HTMLElement, state: State) {
  const { a } = state, w = a.wallet;
  host.innerHTML = sub('Komisi') +
    `<div class="box"><span>Saldo tersedia</span><h2 class="amount">${money(w?.available)}</h2>
 <dl>${[
   ['Total komisi', w?.earned],
   ['Belum dibayar', w ? Math.max(0, w.earned - w.paid) : undefined],
   ['Dalam proses', w?.reserved],
   ['Sudah dibayar', w?.paid],
   ['Komisi penjualan', w?.referral_earned],
   ['Pembelian sendiri', w?.self_purchase_earned],
 ]
   .filter(([, v]) => v != null)
   .map(([k, v]) => `<dt>${k}</dt><dd>${money(Number(v))}</dd>`)
   .join('')}</dl>
 <p>Pembayaran komisi dikelola langsung oleh admin.</p>${row('rekening', 'Atur rekening', 'account')}</div>
 <button class="later" data-action="retry">${icon('reload')}Muat ulang saldo</button><h2>Riwayat pembayaran</h2><div class="box history"></div>`;
  const historyBox = host.querySelector('.history')!;
  const labels: Record<string, string> = {
    pending: 'Menunggu admin',
    processing: 'Sedang diproses',
    paid: 'Sudah ditransfer',
    rejected: 'Ditolak',
  };
  if (!a.withdrawals?.length) historyBox.textContent = 'Belum ada pembayaran komisi.';
  for (const item of a.withdrawals ?? []) {
    const el = document.createElement('article');
    el.innerHTML = `<strong>${money(item.amount)} · ${esc(labels[item.status] ?? item.status)}</strong><small>${new Date(item.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</small>${esc([item.reference, item.note].filter(Boolean).join(' · '))}`;
    if (item.has_proof) {
      const b = document.createElement('button'),
        preview = document.createElement('div');
      b.className = 'later';
      b.textContent = 'Lihat bukti transfer';
      b.onclick = async () => {
        b.disabled = true;
        try {
          const d = await request('/api/registration/affiliate-proof', { id: item.id });
          showPayoutProof(preview, d.proof);
        } catch (e) {
          preview.textContent = errorText(e);
        } finally {
          b.disabled = false;
        }
      };
      el.append(b, preview);
    }
    historyBox.append(el);
  }
}
function promotionSamples(host: HTMLElement, { a, session }: State) {
  const { sale, contest, coupon } = links(a);
  if (!sale && !(session.paid && contest)) return;
  const samples = document.createElement('details');
  samples.id = 'samples';
  samples.className = 'box';
  samples.innerHTML = `<summary>Bahan promosi</summary><label>Produk<select id="product">${sale ? '<option value="sales">AUTOJUALAN</option>' : ''}${session.paid && contest ? '<option value="contest">Kontes 50 Juta</option>' : ''}</select></label>
  <label>Kanal<select id="channel">${promoChannels.map((c) => '<option>' + c + '</option>').join('')}</select></label><div></div>`;
  const draw = () => {
    const goal =
      samples.querySelector<HTMLSelectElement>('#product')!.value === 'contest' ? 'contest' : 'sales';
    const texts = promoTexts(
      goal,
      samples.querySelector<HTMLSelectElement>('#channel')!.value as PromoChannel,
      goal === 'contest' ? contest : sale,
      coupon,
    );
    const list = samples.querySelector('div')!;
    list.replaceChildren();
    for (const text of texts) {
      const p = document.createElement('p'),
        b = document.createElement('button');
      p.textContent = text;
      b.className = 'later';
      b.textContent = 'Salin teks';
      b.onclick = () => void copy(text);
      list.append(p, b);
    }
  };
  samples.onchange = draw;
  draw();
  host.append(samples);
}
export async function show(host: HTMLElement, page: string, state: State) {
  host.className = 'narrow';
  if (page === 'link') return codes(host, state);
  if (page === 'rekening') return bankForm(host, state);
  if (page === 'cairkan' || page === 'komisi') return commission(host, state);
  if (page === 'jaringan') {
    host.innerHTML =
      sub('Jaringan') +
      '<div id="totals"></div><div class="box" id="direct"></div><button class="later">Muat ulang</button>';
    const totals = host.querySelector('#totals')!;
    const load = mountDirectReferrals(
      host.querySelector('#direct')!,
      (_contest, _sales, paid, total, waiting) => {
        totals.innerHTML = `<div>Pendaftar<strong>${total}</strong></div><div>Lunas<strong>${paid}</strong></div><div>Belum lunas<strong>${waiting}</strong></div>`;
      },
    );
    host.querySelector<HTMLButtonElement>('.later')!.onclick = () => {
      totals.replaceChildren();
      void load(true);
    };
    await load();
    return;
  }
  if (page === 'notifikasi') {
    host.innerHTML = sub('Notifikasi');
    const get = async (id?: number) => {
      const result = id
        ? await affiliate(state.session.id, 'affiliate-notification-read', { through_id: id })
        : await affiliate(state.session.id);
      state.a = result;
      const bell = document.querySelector('.notify')!;
      bell.classList.toggle('unread', !!result.payout_inbox?.unread);
      return result.payout_inbox;
    };
    const inbox = createPayoutInbox(
      false,
      (id) => get(id),
      () => get(),
    );
    inbox.render(state.a.payout_inbox);
    inbox.panel.open = true;
    host.append(inbox.panel);
    return;
  }
}
