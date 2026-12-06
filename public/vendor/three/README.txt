three.js (MIT, see LICENSE) — vendored, no build step.

  three.core.min.js, three.module.min.js   r0.178.0 release build
  examples/jsm/geometries/RoundedBoxGeometry.js   from r0.187.0
  examples/jsm/loaders/GLTFLoader.js              r0.178.0
  examples/jsm/environments/RoomEnvironment.js    r0.178.0

RoundedBoxGeometry is taken from r0.187.0 because the r0.178.0 build builds
flat boxes as "pillows" (a 3.68-high slab comes out 2.53 high). The file only
needs BoxGeometry and Vector3, so it runs unchanged on the r0.178 core.
