(() => {
  const shots = {
    lobi: ['./lp3-media/autojualan-lobi.webp', 'Lobi AUTOJUALAN dengan loket Status WhatsApp, Threads, dan Produk'],
    panel: ['./lp3-media/autojualan-aktivasi.webp', 'Menu untuk menghubungkan Threads atau Status WhatsApp']
  };
  const features = {
    kanal: ['01 / KANAL PROMOSI', 'Mulai dari satu kanal dulu.', 'Pilih Status WhatsApp atau Threads dari lobi member. Mulai dari kanal yang sudah kamu pakai.', shots.panel],
    jadwal: ['02 / JADWAL PROMOSI', 'Cek jadwal, lalu aktifkan.', 'Setelah akun terhubung, periksa rencana konten, jadwal, dan tujuan tayang. Promosi baru berjalan setelah kamu memberi izin.', shots.panel],
    konten: ['03 / BANK KONTEN', 'Punya bahan promosi.', 'Buka Bank Konten dari lobi member untuk melihat materi yang tersedia.', shots.lobi],
    komisi: ['04 / AFFILIATE & KOMISI', 'Lihat komisi yang tercatat.', 'Gunakan link referral milikmu dan cek komisi dari penjualan yang memenuhi ketentuan program.', shots.lobi]
  };
  const byId = id => document.getElementById(id);
  function wire(key, choose) {
    const buttons = [...document.querySelectorAll('button[data-' + key + ']')];
    for (const button of buttons) button.addEventListener('click', () => {
      choose(button.dataset[key]);
      for (const item of buttons) item.setAttribute('aria-pressed', String(item === button));
    });
  }
  function image(id, [path,description]) {
    const img = byId(id);
    img.alt = description;
    img.src = path;
  }
  wire('shot', key => {
    image('product-shot', shots[key]);
    byId('product-shot').classList.toggle('panel', key === 'panel');
  });
  wire('feature', key => {
    const [label,title,desc,shot] = features[key];
    byId('feat-label').textContent = label;
    byId('feat-title').textContent = title;
    byId('feat-desc').textContent = desc;
    image('feat-shot', shot);
  });
})();
