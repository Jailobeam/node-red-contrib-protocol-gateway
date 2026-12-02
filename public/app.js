'use strict';
// Application bootstrap; feature code lives in public/app/.
(async () => {
  try {
    const initial = await Promise.all([api('config'), api('meta')]);
    config = initial[0];
    gatewayMeta = initial[1];
    $('#apply').disabled = true;
    await refresh();
    render();
    setInterval(refresh, 2000);
  } catch (e) {
    message(e.message, true);
  }
})();
