// The database resolves the member from the gateway session. Never forward a client-supplied owner.
export async function memberProfile({ url, key, cap, secret, ip, data }, reply) {
  const fields = ['display_name', 'city', 'contact_email', 'contact_phone', 'version'];
  const saving = Object.keys(data).length > 0;
  if (saving) {
    if (Object.keys(data).length !== fields.length || fields.some((k) => typeof data[k] !== 'string'))
      return reply(400, { error: 'Isian profil tidak lengkap.' });
    data = Object.fromEntries(fields.map((k) => [k, data[k].trim()]));
    if (
      data.display_name.length < 2 ||
      data.display_name.length > 60 ||
      data.city.length > 60 ||
      /[\p{Cc}<>]/u.test(data.display_name + data.city) ||
      !data.version
    )
      return reply(400, { error: 'Periksa nama tampilan dan kota.' });
    if (
      data.contact_email &&
      (data.contact_email.length > 150 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(data.contact_email))
    )
      return reply(400, { error: 'Periksa alamat email kontak.' });
    if (data.contact_phone && !/^(?:\+?62|0)8\d{7,12}$/.test(data.contact_phone))
      return reply(400, { error: 'Gunakan nomor WhatsApp dengan awalan 08 atau 628.' });
  }
  try {
    const response = await fetch(url + '/rest/v1/rpc/autojualan_member_profile', {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ k: cap, secret, ip, data }),
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) throw Error();
    const result = await response.json();
    if (result.status === 'denied')
      return reply(403, { error: 'Sesi berubah. Masuk kembali untuk mengedit profil.' });
    if (result.status === 'invalid') return reply(400, { error: 'Periksa data profil.' });
    if (result.status === 'conflict')
      return reply(409, { error: 'Profil sudah berubah. Muat ulang halaman sebelum mengedit lagi.' });
    const p = result.profile;
    if (
      result.status !== 'ok' ||
      !/^HJ-[A-F0-9]{12}$/.test(p?.id) ||
      fields.some((k) => typeof p[k] !== 'string') ||
      !p.version ||
      (saving && (data.version === p.version || fields.some((k) => k !== 'version' && p[k] !== data[k])))
    )
      throw Error();
    return reply(200, { profile: Object.fromEntries(['id', ...fields].map((k) => [k, p[k]])) });
  } catch {
    return reply(503, {
      error: saving
        ? 'Penyimpanan belum terkonfirmasi. Periksa profil sebelum mencoba lagi.'
        : 'Profil belum bisa dimuat. Coba lagi.',
    });
  }
}
