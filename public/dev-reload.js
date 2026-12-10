async function enableLiveReload() {
  let previous;
  async function check() {
    try {
      const response = await fetch('/__dev/version', { cache: 'no-store' });
      if (response.status === 404) return;
      if (response.ok) {
        const { version } = await response.json();
        if (previous && previous !== version) {
          location.reload();
          return;
        }
        previous = version;
      }
    } catch {
      // The server can be briefly unavailable while it restarts.
    }
    setTimeout(check, 1000);
  }
  check();
}