const byId = (id) => document.getElementById(id);
const areas = document.querySelectorAll('.area-choice');
for (const area of areas) {
  area.addEventListener('click', () => {
    for (const item of areas) item.setAttribute('aria-pressed', String(item === area));
    const { title, alt } = area.dataset;
    const image = byId('gallery-image');
    image.src = area.querySelector('img').src;
    image.alt = alt;
    byId('gallery-title').textContent = title;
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
const memberLogin = byId('member-login');
function updateSticky() {
  sticky.hidden = dialog.open || trailer.open || memberLogin.open;
}
for (const popup of [dialog, trailer, memberLogin]) {
  popup.addEventListener('close', updateSticky);
  popup.addEventListener('toggle', updateSticky);
}
for (const button of document.querySelectorAll('[data-checkout], #open-member-login')) {
  button.addEventListener('click', () => setTimeout(updateSticky, 0));
}
updateSticky();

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
for (const popup of [dialog, trailer, memberLogin]) popup.addEventListener('click', closeOnBackdrop);

dialog.addEventListener('close', updateSticky);
dialog.addEventListener('toggle', updateSticky);
