// Never assume consent from an absent checkbox or a dismissed confirmation.
export function requestRegistrationConsent(prompt, checkbox, fallback) {
  if (!prompt) return Promise.resolve(checkbox?.checked === true);
  if (prompt.open) return Promise.resolve(false);
  if (typeof prompt.showModal !== 'function') return Promise.resolve(fallback() === true);
  prompt.returnValue = 'cancel';
  return new Promise(resolve => {
    const onClose = () => resolve(prompt.returnValue === 'agree');
    prompt.addEventListener('close', onClose, {once:true});
    try { prompt.showModal(); }
    catch {
      prompt.removeEventListener('close', onClose);
      resolve(false);
    }
  });
}
