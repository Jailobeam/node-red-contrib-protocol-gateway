'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const dir = process.argv[2];
function patch(file, from, to) {
  const name = path.join(dir, file);
  let s = fs.readFileSync(name, 'utf8');
  if (!s.includes(from)) throw Error('Native source mismatch: ' + file);
  fs.writeFileSync(name, s.replace(from, to));
}
patch(
  'src/cs104_server.cc',
  '        CS104_Slave_setLocalPort(server, port);',
  `        CS104_Slave_setLocalPort(server, port);
        std::string bindIp = "0.0.0.0";
        if (config.Has("ip") && config.Get("ip").IsString()) {
            bindIp = config.Get("ip").As<Napi::String>().Utf8Value();
        }
        CS104_Slave_setLocalAddress(server, bindIp.c_str());`,
);
patch(
  'src/cs104_server.cc',
  '                started = true;',
  '                started = CS104_Slave_isRunning(server);',
);
patch(
  'src/iec60870.cc',
  '    return exports;',
  '    exports.Set("gatewayLocalAddressSupport", Napi::Boolean::New(env, true));\n    return exports;',
);
const binding = {
  targets: [
    {
      target_name: 'addon_iec60870',
      sources: [
        'src/cs104_client.cc',
        'src/cs101_master_balanced.cc',
        'src/cs101_master_unbalanced.cc',
        'src/cs104_server.cc',
        'src/cs101_slave1.cc',
        'src/iec60870.cc',
      ],
      include_dirs: [
        '<!@(node -p "require(\'node-addon-api\').include")',
        'lib/src/inc/api',
        'lib/src/inc/internal',
        'lib/src/hal/inc',
        'lib/src/tls',
        'src',
      ],
      defines: ['NAPI_CPP_EXCEPTIONS'],
      cflags: ['-fPIC'],
      cflags_cc: ['-std=c++17', '-fexceptions', '-fPIC'],
      'cflags_cc!': ['-fno-exceptions'],
      libraries: ['<(module_root_dir)/lib/build/lib60870_linux_x64.a', '-lpthread'],
    },
  ],
};
fs.writeFileSync(path.join(dir, 'binding.gyp'), JSON.stringify(binding, null, 2));
fs.writeFileSync(
  path.join(dir, 'package.json'),
  JSON.stringify(
    {
      name: 'gateway-native-build',
      private: true,
      version: '1.0.0',
      dependencies: { 'node-addon-api': '8.3.1', 'node-gyp': '11.5.0' },
    },
    null,
    2,
  ),
);
require('./patch-command-native.cjs')(dir);
console.log('Native IPv4 bind-address and command patches applied.');
