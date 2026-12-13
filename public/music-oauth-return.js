(() => {
  const params = new URLSearchParams(location.search);
  const state = params.get('state');
  // Scrub one-time codes even on an invalid callback.
  history.replaceState(null, '', location.pathname);
  const status = document.getElementById('status');
  if (!state || !/^mss_music_[a-f0-9]{64}$/.test(state)) {
    status.textContent = 'Retour OAuth non reconnu / Invalid OAuth callback.';
    return;
  }
  try {
    const channel = new BroadcastChannel(state);
    channel.postMessage({state, code: params.get('error') ? null : params.get('code'), error: params.get('error')});
    setTimeout(() => { channel.close(); status.textContent = 'Tu peux fermer cette fenêtre / You may close this window.'; window.close(); }, 500);
  } catch {
    status.textContent = 'Retour impossible. Reviens dans MSS et réessaie / Return to MSS and retry.';
  }
})();
