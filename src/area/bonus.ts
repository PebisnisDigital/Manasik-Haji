import { lessonPreviews, libraryPreviews } from './catalog.ts';
import { libraryFrontCover } from '../cityLibraryCovers.ts';
import { openLibraryDownload } from '../cityLibraryDownload.ts';
import { esc, icon, locked, modal, request, errorText, type State } from './shared.ts';

export function show(host: HTMLElement, page: string, { session }: State) {
  const action = (key: 'download' | 'play', label: string) =>
    `<span class="pill ${session.paid ? '' : 'locked'}">${session.paid ? icon(key) + label : icon('lock') + 'Terkunci'}</span>`;
  const heading = (title: string) => `<h1 class="burst">${title}<i aria-hidden="true"></i></h1>`;
  if (page === 'game') {
    host.className = 'game narrow';
    host.innerHTML = `<img src="/lp3-media/game-bonus/simulasi-mataf.webp" alt="Simulasi tawaf di sekitar Ka'bah" width="640" height="360">
      <div class="gameInfo">${heading('Game Manasik Haji')}
        <div class="gameActions">
          <button class="primary">${session.paid ? icon('play') + 'Mulai bermain' : icon('lock') + 'Terkunci'}</button>
          ${session.paid ? '<a class="later" href="/member-area?mode=3d">Buka Kota 3D</a>' : ''}
        </div>
      </div>`;
    host.querySelector('button')!.onclick = () =>
      session.paid ? location.assign('/district.html?board=magic') : locked(session, 'Game Manasik Haji');
    return;
  }
  const books = page === 'ebook';
  const items = books ? libraryPreviews : Object.entries(lessonPreviews).map(([id, v]) => ({ ...v, id }));
  host.innerHTML =
    heading(items.length + (books ? ' Ebook Bisnis' : ' Kelas AI')) +
    `<div class="${books ? 'books' : 'classes'}">${items
      .map(
        ({ id, title, cover }, i) =>
          `<button data-index="${i}"><img loading="lazy" decoding="async" alt="" src="${books ? libraryFrontCover(id) : '/lp3-media/' + cover}">
   <span class="info">${books ? '' : '<small>Kelas AI ' + (i + 1) + '</small>'}<strong>${esc(title)}</strong>${books ? action('download', 'Download') : action('play', 'Tonton')}</span>${books ? '' : icon('next')}</button>`,
      )
      .join('')}</div>`;
  for (const btn of host.querySelectorAll('button')) {
    btn.onclick = async () => {
      const item = items[Number(btn.dataset.index)];
      if (!session.paid) {
        locked(session, item.title);
        return;
      }
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      try {
        if (books) {
          if (!openLibraryDownload(item.id)) throw Error('Link e-book belum tersedia. Muat ulang halaman lalu coba lagi.');
        } else {
          const lesson = await request('/api/registration/member-lesson', { lesson: item.id });
          if (!host.isConnected) return;
          if (!/^[A-Za-z0-9_-]{11}$/.test(lesson.video)) throw Error('Video belum tersedia.');
          modal(
            item.title,
            `<iframe title="Video kelas AI" src="https://www.youtube-nocookie.com/embed/${lesson.video}?rel=0&playsinline=1" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>${lesson.example ? '<p>Video contoh. Materi lengkap kelas ini belum tersedia.</p>' : `<p><a rel="noopener noreferrer" target="_blank" href="https://www.youtube.com/watch?v=${lesson.video}">Buka materi di YouTube</a></p>`}`,
          );
        }
      } catch (e) {
        if (host.isConnected) modal(item.title, `<p role="alert">${esc(errorText(e))}</p>`);
      } finally {
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
      }
    };
  }
}
