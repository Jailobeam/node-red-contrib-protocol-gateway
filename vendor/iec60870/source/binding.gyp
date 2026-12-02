{
  "targets": [
    {
      "target_name": "addon_iec60870",
      "sources": [
        "src/cs104_client.cc",
        "src/cs101_master_balanced.cc",
        "src/cs101_master_unbalanced.cc",
        "src/cs104_server.cc",
        "src/cs101_slave1.cc",
        "src/iec60870.cc"
      ],
      "include_dirs": [
        "<!@(node -p \"require('node-addon-api').include\")",
        "lib/src/inc/api",
        "lib/src/inc/internal",
        "lib/src/hal/inc",
        "lib/src/tls",
        "src"
      ],
      "defines": [
        "NAPI_CPP_EXCEPTIONS"
      ],
      "cflags": [
        "-fPIC"
      ],
      "cflags_cc": [
        "-std=c++17",
        "-fexceptions",
        "-fPIC"
      ],
      "cflags_cc!": [
        "-fno-exceptions"
      ],
      "libraries": [
        "<(module_root_dir)/lib/build/lib60870_linux_x64.a",
        "-lpthread"
      ]
    }
  ]
}