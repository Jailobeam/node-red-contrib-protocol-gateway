'use strict';
const Native = require('./iec-native');
let stack;
process.on('message', (msg) => {
  try {
    if (msg.action === 'config') {
      stack = new Native(msg.config, (event) => {
        if (process.connected) process.send(event);
      });
      stack.start();
    }
    if (msg.action === 'value') stack?.publish(msg.id, msg.value, msg.quality);
    if (msg.action === 'commandReply') stack?.reply(msg.requestId, msg.result);
  } catch (e) {
    if (process.connected) process.send({ event: 'error', message: e.stack || e.message });
  }
});
process.on('disconnect', () => process.kill(process.pid, 'SIGKILL'));
