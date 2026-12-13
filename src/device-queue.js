'use strict';
module.exports = function deviceQueue(valid) {
  let tail = Promise.resolve(),
    count = 0;
  return function run(task) {
    if (count >= 64) return Promise.reject(Error('Geräte-Warteschlange ist voll.'));
    count++;
    const result = tail.then(async () => {
      if (!valid()) throw Error('Auftrag wegen geänderter Konfiguration abgebrochen.');
      return task();
    });
    tail = result
      .catch(() => {})
      .finally(() => {
        count--;
      });
    return result;
  };
};
