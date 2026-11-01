---
"faceid": patch
---

Shrink the Windows installer from 331 MB to 61 MB and ship it as a single `.exe`. Windows now uses the system WebView2 renderer instead of a bundled copy of Chromium, and face recognition loads the plain WebAssembly build of ONNX Runtime, which is half the size.
