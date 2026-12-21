// What the graphics card holds for the game (#1894), worked out from the scene: tools/perf.mjs runs `gpuMemory` in the page, so it is
// self-contained (no imports, no helpers outside it: puppeteer sends only the function's own text) and reads three.js's objects by their marks
// (`isMesh`, `isTexture`, `renderTarget`), not by class. Tested on a made-up scene in tests/gpuMemory.test.js.
//
// It counts what can be reached: every geometry in the scene (shown or not, as one hidden may still be on the card), every texture and render
// target in it that `onCard` says three.js has sent to the card (it sends one at its first draw), each picture once however many textures
// share it, and the screen's own buffers; textures in the scene not yet sent are given apart, as `notOnCard`. What the game keeps out of the
// scene and three.js has uploaded (a spare body in a pool) is not reachable, so three.js's own counts are given beside, and a gap between them
// says how much. Whether a geometry has been sent can't be read from outside three.js, so every one in the scene is counted.

/**
 * The bytes on the graphics card, by what holds them: { mb, geometries, textures, shadows, mirrors, targets, screen, notOnCard (each
 * { count, mb }), three: { geometries, textures }, biggestTextures, biggestGeometries } with the `top` biggest of each by name.
 * `targets` are render targets not reachable from the scene, each `{ target, kind, name }` ('mirror' or 'target'); `screen` is the drawing
 * buffer's size in pixels and its antialiasing samples (0 for none); `info` is `renderer.info.memory`; `onCard(texture)` says whether three.js
 * has sent a texture, or a render target's texture, to the card (everything, if not given).
 */
export function gpuMemory(scene, { targets = [], screen = null, info = null, top = 20, onCard = () => true } = {}) {
  const MB = 1e6;
  // Bytes a texel by format (three.js's constants), and a channel by type. RGB is stored padded to four on the cards we aim at.
  const CHANNELS = { 1021: 1, 1022: 4, 1023: 4, 1024: 1, 1025: 2, 1026: 1, 1027: 1, 1028: 1, 1029: 1, 1030: 2, 1031: 2, 1032: 4, 1033: 4 };
  const TYPE = { 1009: 1, 1010: 1, 1011: 2, 1012: 2, 1013: 4, 1014: 4, 1015: 4, 1016: 2 };
  const PACKED = { 1017: 2, 1018: 2, 1020: 4, 35902: 4, 35899: 4 }; // a whole texel in so many bytes, whatever the format
  const MIPMAP_FILTERS = new Set([1004, 1005, 1007, 1008]);
  const texel = (t) => PACKED[t.type] ?? (CHANNELS[t.format] ?? 4) * (TYPE[t.type] ?? 1);
  const mipped = (t) => (t.generateMipmaps && MIPMAP_FILTERS.has(t.minFilter) ? 4 / 3 : 1); // the smaller copies add a third
  const sizeOf = (img) => ({ w: img?.width ?? img?.naturalWidth ?? img?.videoWidth ?? 0, h: img?.height ?? img?.naturalHeight ?? img?.videoHeight ?? 0, d: img?.depth ?? 1 });

  const tally = () => ({ count: 0, bytes: 0 });
  const sums = { geometries: tally(), textures: tally(), shadows: tally(), mirrors: tally(), targets: tally() };
  const notOnCard = tally();
  const texList = [];
  const geoList = [];
  const seenTex = new Set();
  const seenTarget = new Set();
  const seenGeo = new Set();
  const seenArray = new Set();

  const pathOf = (o) => {
    const names = [];
    for (let p = o; p && names.length < 3; p = p.parent) if (p.name) names.unshift(p.name);
    return names.join('/') || o.type || 'object';
  };

  /** One render target, once: each of its colour textures, its depth (a texture or a buffer) and its antialiased copies. */
  const addTarget = (rt, kind, name) => {
    if (!rt || seenTarget.has(rt) || !onCard(rt.texture)) return;
    seenTarget.add(rt);
    const layers = rt.isWebGLCubeRenderTarget ? 6 : rt.depth ?? 1;
    const px = rt.width * rt.height * layers;
    const samples = rt.samples ?? 0;
    let bytes = 0;
    for (const t of rt.textures ?? [rt.texture]) {
      seenTex.add(t);
      bytes += px * texel(t) * mipped(t) * (samples ? 1 + samples : 1);
    }
    if (rt.depthTexture) {
      seenTex.add(rt.depthTexture);
      bytes += px * texel(rt.depthTexture);
    } else if (rt.depthBuffer) bytes += px * 4 * Math.max(1, samples); // depth 24, or 24 and stencil 8, in four bytes
    sums[kind].count++;
    sums[kind].bytes += bytes;
    texList.push({ name: name || rt.texture?.name || `${kind} ${rt.width}×${rt.height}`, width: rt.width, height: rt.height, mb: bytes / MB });
  };

  const addTexture = (t, where) => {
    if (!t?.isTexture || seenTex.has(t)) return;
    if (t.renderTarget) return addTarget(t.renderTarget, 'targets', t.name || where);
    // Textures made from one picture (a clone) share one copy on the card: the picture is counted once.
    const picture = t.source ?? t;
    if (seenTex.has(picture)) return;
    seenTex.add(t);
    seenTex.add(picture);
    let bytes = 0;
    if (t.isCompressedTexture || (t.mipmaps?.length && t.mipmaps[0]?.data)) {
      for (const m of t.mipmaps) bytes += m.data?.byteLength ?? 0;
    } else {
      const faces = t.isCubeTexture ? t.image ?? [] : [t.image];
      for (const img of faces) {
        const { w, h, d } = sizeOf(img);
        bytes += w * h * d * texel(t);
      }
      bytes *= mipped(t);
    }
    const { w, h } = sizeOf(t.isCubeTexture ? t.image?.[0] : t.image);
    const src = typeof t.image?.src === 'string' ? t.image.src.replace(/.*\//, '').replace(/\?.*/, '') : '';
    if (!onCard(t)) {
      notOnCard.count++;
      notOnCard.bytes += bytes;
      return;
    }
    sums.textures.count++;
    sums.textures.bytes += bytes;
    texList.push({ name: t.name || src || where, width: w, height: h, mb: bytes / MB });
  };

  /** An attribute's bytes, once for the array it lives in (interleaved ones share one). Three.js may drop an array once it is uploaded, so
   * a missing one is worked out from its count, in floats. */
  const arrayBytes = (a) => {
    if (!a) return 0;
    const arr = a.isInterleavedBufferAttribute ? a.data?.array : a.array;
    if (arr) {
      if (seenArray.has(arr)) return 0;
      seenArray.add(arr);
      return arr.byteLength;
    }
    return (a.count ?? 0) * (a.itemSize ?? 1) * 4;
  };

  const addGeometry = (geo, o) => {
    if (!geo || seenGeo.has(geo)) return;
    seenGeo.add(geo);
    let bytes = arrayBytes(geo.index);
    for (const a of Object.values(geo.attributes ?? {})) bytes += arrayBytes(a);
    for (const list of Object.values(geo.morphAttributes ?? {})) for (const a of list) bytes += arrayBytes(a);
    sums.geometries.count++;
    sums.geometries.bytes += bytes;
    geoList.push({ name: geo.name || pathOf(o), mb: bytes / MB });
  };

  const addMaterial = (m, o) => {
    if (!m) return;
    const where = `${m.name || m.type}`;
    for (const [k, v] of Object.entries(m)) if (v?.isTexture) addTexture(v, `${where}.${k} on ${pathOf(o)}`);
    for (const [k, u] of Object.entries(m.uniforms ?? {})) {
      const vs = Array.isArray(u?.value) ? u.value : [u?.value];
      for (const v of vs) if (v?.isTexture) addTexture(v, `${where}.${k} on ${pathOf(o)}`);
    }
  };

  // The mirrors and anything else named first, so a picture found on a material below is counted as what it is.
  for (const { target, kind, name } of targets) addTarget(target, kind === 'mirror' ? 'mirrors' : 'targets', name);
  addTexture(scene.background, 'scene.background');
  addTexture(scene.environment, 'scene.environment');
  scene.traverse((o) => {
    if (o.isLight && o.shadow?.map) {
      addTarget(o.shadow.map, 'shadows', `${o.name || o.type} shadow`);
      addTarget(o.shadow.mapPass, 'shadows', `${o.name || o.type} shadow pass`);
    }
    if (o.geometry) addGeometry(o.geometry, o);
    if (o.isInstancedMesh) {
      // The instances' matrices and colours are buffers of their own on the card, counted with the geometries under the mesh's name.
      const bytes = arrayBytes(o.instanceMatrix) + arrayBytes(o.instanceColor);
      if (bytes) {
        sums.geometries.bytes += bytes;
        geoList.push({ name: `${pathOf(o)} instances`, mb: bytes / MB });
      }
    }
    if (o.skeleton?.boneTexture) addTexture(o.skeleton.boneTexture, `${pathOf(o)} bones`);
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) addMaterial(m, o);
  });

  // The screen: its back buffer's colour and depth at each antialiasing sample, and the colour it resolves to and shows.
  const screenBytes = screen ? screen.width * screen.height * ((4 + 4) * Math.max(1, screen.samples ?? 0) + 4 * 2) : 0;
  const mb = (t) => ({ count: t.count, mb: t.bytes / MB });
  const total = Object.values(sums).reduce((s, t) => s + t.bytes, 0) + screenBytes;
  const biggest = (xs) => xs.sort((a, b) => b.mb - a.mb).slice(0, top);
  return {
    mb: total / MB,
    geometries: mb(sums.geometries),
    textures: mb(sums.textures),
    shadows: mb(sums.shadows),
    mirrors: mb(sums.mirrors),
    targets: mb(sums.targets),
    screen: { count: screen ? 1 : 0, mb: screenBytes / MB },
    notOnCard: mb(notOnCard),
    three: { geometries: info?.geometries, textures: info?.textures },
    biggestTextures: biggest(texList),
    biggestGeometries: biggest(geoList),
  };
}
