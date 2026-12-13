'use strict';
const fs = require('node:fs'),
  path = require('node:path');
function patchCommands(dir) {
  const file = path.join(dir, 'src/cs104_server.cc');
  let source = fs.readFileSync(file, 'utf8');
  if (!source.includes('gateway command metadata')) {
    function replace(from, to) {
      if (!source.includes(from)) throw Error('Native command patch mismatch');
      source = source.replace(from, to);
    }
    replace(
      '    int receivedAsduAddress = CS101_ASDU_getCA(asdu);',
      `    int receivedAsduAddress = CS101_ASDU_getCA(asdu);
    // gateway command metadata
    int receivedCot = CS101_ASDU_getCOT(asdu);
    int receivedOriginator = CS101_ASDU_getOA(asdu);
    bool receivedTest = CS101_ASDU_isTest(asdu);
    bool receivedNegative = CS101_ASDU_isNegative(asdu);`,
    );
    replace(
      '                msg.Set("val", Napi::Number::New(env, val));',
      `                msg.Set("val", Napi::Number::New(env, val));
                msg.Set("cot", Napi::Number::New(env, receivedCot));
                msg.Set("originator", Napi::Number::New(env, receivedOriginator));
                msg.Set("test", Napi::Boolean::New(env, receivedTest));
                msg.Set("negative", Napi::Boolean::New(env, receivedNegative));
                msg.Set("elements", Napi::Number::New(env, numberOfElements));`,
    );
    replace(
      'CS101_ASDU asdu = CS101_ASDU_create(alParams, false, (CS101_CauseOfTransmission)cot, 0, asduAddress, false, false);',
      `bool negative = firstCmd.Has("negative") && firstCmd.Get("negative").ToBoolean().Value();
            bool test = firstCmd.Has("test") && firstCmd.Get("test").ToBoolean().Value();
            int originator = firstCmd.Has("originator") ? firstCmd.Get("originator").As<Napi::Number>().Int32Value() : 0;
            CS101_ASDU asdu = CS101_ASDU_create(alParams, false, (CS101_CauseOfTransmission)cot, originator, asduAddress, test, negative);`,
    );
    replace(
      '                case C_SE_NB_1: {',
      `                case C_SE_NA_1: {
                    float value = std::stof(cmdObj.Get("value").As<Napi::String>().Utf8Value());
                    if (!std::isfinite(value) || value < -1.0f || value > 1.0f) {
                        CS101_ASDU_destroy(asdu);
                        Napi::RangeError::New(env, "Normalized setpoint out of range").ThrowAsJavaScriptException();
                        return env.Undefined();
                    }
                    SetpointCommandNormalized se = SetpointCommandNormalized_create(NULL, ioa, value, bselCmd, ql);
                    CS101_ASDU_addInformationObject(asdu, (InformationObject)se);
                    SetpointCommandNormalized_destroy(se);
                    break;
                }
                case C_SE_NB_1: {`,
    );
    source = '#include <cmath>\n' + source;
    fs.writeFileSync(file, source);
  }
  const init = path.join(dir, 'src/iec60870.cc');
  let exports = fs.readFileSync(init, 'utf8');
  if (!exports.includes('gatewayCommandSupport')) {
    exports = exports.replace(
      '    return exports;',
      '    exports.Set("gatewayCommandSupport", Napi::Boolean::New(env, true));\n    return exports;',
    );
    fs.writeFileSync(init, exports);
  }
}
if (require.main === module) patchCommands(process.argv[2]);
module.exports = patchCommands;
