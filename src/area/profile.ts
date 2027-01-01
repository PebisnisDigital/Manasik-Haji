import { ADMIN_WHATSAPP } from '../registrationHandoff.ts';
import { memberInstallAvailable } from './install.ts';
import { logoutButton } from '../memberLogout.ts';
import { close, errorText, esc, icon, modal, request, row, toast, type Session } from './shared.ts';

export type Profile = {
  id: string;
  display_name: string;
  city: string;
  contact_email: string;
  contact_phone: string;
  version: string;
};
const endpoint = '/api/registration/member-profile';

export async function requestProfile(id: string, body: object = {}): Promise<Profile> {
  const { profile } = await request(endpoint, body);
  if (profile?.id !== id || !profile.version) throw Error('Sesi berubah. Muat ulang halaman.');
  return profile;
}

export function renderProfile(
  host: HTMLElement,
  session: Session,
  membership: string,
  profile: Profile | undefined,
  onSave: (next: Profile) => void,
) {
  host.className = 'profile narrow';
  host.innerHTML = `<h1>Profile</h1>
    <div class="rows">
      ${
        profile
          ? `<button class="row editProfile" type="button">${icon('profile')}
        <span><strong>${esc(profile.display_name)}</strong><small>${esc(profile.city || session.id)}</small></span>
        <b>Edit profil</b>${icon('next')}</button>`
          : '<button class="row" data-action="retry">Profil belum dimuat · Coba lagi</button>'
      }
      ${row('identity', 'Data pendaftaran', 'accountData')}
      ${row('rekening', 'Atur rekening', 'account')}
      ${row('settings', 'Pengaturan', 'settings')}
      ${row('push-settings', 'Notifikasi perangkat', 'bell')}
      ${memberInstallAvailable() ? '<button type="button" class="row" data-action="install-app" data-member-install>'+icon('settings')+'<span>Instal aplikasi</span>'+icon('next')+'</button>' : ''}
    </div>${membership}`;
  const logout = logoutButton();
  logout.classList.add('later');
  logout.prepend(document.createRange().createContextualFragment(icon('out')));
  host.append(logout);
  if (!profile) return;
  host.querySelector<HTMLButtonElement>('.editProfile')!.onclick = () => {
    const el = modal(
      'Edit profil',
      `<form class="profileForm">
      <label>Nama tampilan<input required name="display_name" autocomplete="nickname" minlength="2" maxlength="60" value="${esc(profile.display_name)}"></label>
      <label>Kota<input name="city" autocomplete="address-level2" maxlength="60" value="${esc(profile.city)}"></label>
      <label>Email kontak<input type="email" name="contact_email" autocomplete="email" maxlength="150" value="${esc(profile.contact_email)}"></label>
      <label>WhatsApp kontak<input type="tel" name="contact_phone" autocomplete="tel" maxlength="20" placeholder="08…" value="${esc(profile.contact_phone)}"></label>
      <small>Hanya nama tampilan yang wajib diisi. Kontak profil tidak mengubah data masuk atau pembayaran.</small>
      <div role="alert" hidden></div>
      <button class="primary">Simpan perubahan</button></form>`,
    );
    const form = el.querySelector('form')!;
    const inputs = form.querySelectorAll('input');
    const submit = form.querySelector('button')!;
    const alert = form.querySelector<HTMLElement>('[role=alert]')!;
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (submit.disabled) return;
      const fields = new FormData(form);
      fields.set('contact_phone', String(fields.get('contact_phone')).replace(/[ ()-]/g, ''));
      alert.hidden = true;
      inputs.forEach((input) => (input.readOnly = true));
      submit.disabled = true;
      submit.textContent = 'Menyimpan…';
      try {
        const next = await requestProfile(session.id, {
          ...Object.fromEntries(fields),
          version: profile.version,
        });
        if (el.isConnected) close();
        onSave(next);
        if (host.isConnected) {
          renderProfile(host, session, membership, next, onSave);
          host.querySelector<HTMLButtonElement>('.editProfile')?.focus();
        }
        toast('Profil tersimpan.');
      } catch (err) {
        alert.textContent = errorText(err);
        alert.hidden = false;
        if (!el.isConnected) toast(errorText(err));
        else alert.scrollIntoView({ block: 'nearest' });
      } finally {
        inputs.forEach((input) => (input.readOnly = false));
        submit.disabled = false;
        submit.textContent = 'Simpan perubahan';
      }
    };
  };
}

export function showRegistration(session: Session) {
  const details = [
    ['Nama', session.name],
    ['ID member', session.id],
    ['Email', session.email],
    ['WhatsApp', session.phone],
  ];
  modal(
    'Data pendaftaran',
    `<dl>${details
      .filter(([, v]) => v)
      .map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`)
      .join('')}</dl>
    <p>Hubungi admin untuk verifikasi perubahan data masuk dan pembayaran.</p>
    <a class="later" target="_blank" rel="noopener noreferrer" href="https://wa.me/${ADMIN_WHATSAPP}">Hubungi admin</a>`,
  );
}
