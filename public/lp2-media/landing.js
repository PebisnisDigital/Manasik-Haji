const byId = (id) => document.getElementById(id);
const areas = document.querySelectorAll('.area-choice');
for (const area of areas) {
  area.addEventListener('click', () => {
    for (const item of areas) item.setAttribute('aria-pressed', String(item === area));
    const { level, title, mission, alt } = area.dataset;
    const image = byId('gallery-image');
    image.src = area.querySelector('img').src;
    image.alt = alt;
    byId('gallery-level').textContent = `Level ${level} / 12`;
    byId('gallery-title').textContent = title;
    byId('gallery-mission').textContent = mission;
  });
}

const trailer = byId('trailer');
const film = byId('game-film');
const playButton = byId('open-trailer');
playButton.addEventListener('click', () => {
  trailer.showModal();
  updateSticky();
  // Native video controls stay available if a browser requires a second tap.
  film.play().catch(() => {});
});
byId('close-trailer').addEventListener('click', () => trailer.close());
trailer.addEventListener('close', () => {
  film.pause();
  film.currentTime = 0;
  updateSticky();
  playButton.focus({ preventScroll: true });
});

const dialog = byId('checkout');
const sticky = byId('sticky');
const hero = document.querySelector('.hero');
const pricing = byId('harga');
const mobile = matchMedia('(max-width: 640px)');

function updateSticky() {
  const priceRect = pricing.getBoundingClientRect();
  sticky.hidden =
    !mobile.matches ||
    dialog.open ||
    trailer.open ||
    hero.getBoundingClientRect().bottom > 0 ||
    (priceRect.bottom > 0 && priceRect.top < innerHeight);
}
const observer = new IntersectionObserver(updateSticky);
observer.observe(hero);
observer.observe(pricing);
mobile.addEventListener('change', updateSticky);

function closeOnBackdrop(event) {
  const popup = event.currentTarget;
  if (event.target !== popup) return;
  const rect = popup.getBoundingClientRect();
  if (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  )
    popup.close();
}
for (const popup of [dialog, trailer]) popup.addEventListener('click', closeOnBackdrop);

dialog.addEventListener('close', updateSticky);
dialog.addEventListener('toggle', updateSticky);
