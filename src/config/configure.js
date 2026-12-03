const form = document.querySelector('#connection-form');
const testButton = document.querySelector('#test-button');
const installLink = document.querySelector('#install-link');
const status = document.querySelector('#status');
const serverUrl = document.querySelector('#server-url');
const serverToken = document.querySelector('#server-token');
let connectionTested = false;

function configValue() {
  const value = {};
  if (serverUrl.value.trim()) value.serverUrl = serverUrl.value.trim();
  if (serverToken.value) value.serverToken = serverToken.value;
  return value;
}

function updateInstallLink() {
  const hasServer = Boolean(serverUrl.value.trim() || serverToken.value);
  const ready = !hasServer || connectionTested;
  const config = encodeURIComponent(JSON.stringify(configValue()));
  installLink.href = `stremio://${window.location.host}/${config}/manifest.json`;
  installLink.classList.toggle('disabled', !ready);
  installLink.setAttribute('aria-disabled', String(!ready));
}

form.addEventListener('input', () => {
  connectionTested = false;
  status.textContent = 'Testez la connexion après toute modification du serveur ou du jeton.';
  status.classList.remove('error');
  updateInstallLink();
});

testButton.addEventListener('click', async () => {
  if (!serverUrl.value.trim() || !serverToken.value) {
    status.textContent = 'Saisissez une adresse et un jeton de lecture seule.';
    status.classList.add('error');
    return;
  }
  testButton.disabled = true;
  status.textContent = 'Test de connexion…';
  status.classList.remove('error');
  try {
    const response = await fetch('/api/connection-test', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ serverUrl: serverUrl.value.trim(), serverToken: serverToken.value }),
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.message || 'Connexion impossible.');
    connectionTested = true;
    status.textContent = result.message;
  } catch (error) {
    status.textContent = error.message || 'Connexion impossible.';
    status.classList.add('error');
  } finally {
    testButton.disabled = false;
    updateInstallLink();
  }
});

updateInstallLink();
