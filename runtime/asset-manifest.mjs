// This core-only build is pinned across the downloader, browser cache and progress meter.
export const mirrorCommit = 'a8aed095534e67061e2626b94e8e69193099091d';

const files = [
  ['lean.js', 148402, '63aa7b004435f3d90cf19d7c3b3e3284726701ea06da8bc70b015125e1a38b24'],
  ['lean.wasm.gz', 17335349, '83c64ce7a613b26463c46a1faae1e43cada4f01b3787365855dc6dc461f0fea5'],
  ['core-layer.json', 313732, 'ff5146fffcaf09db2693c57842fe9828213d70c715418571f5330e2063647910'],
  ['core-lib/artifacts-000.pack', 6609819, '69822644e0f084c38262d2984f9fdbf21d00f402f8b3cb695d8608bae3a1c96f'],
  ['core-lib/artifacts-001.pack', 7211654, '19cf2b5f4b9bd30331e6f874ad9dc04d63eb2eb2983de7711194d458862b6ae6'],
  ['core-lib/artifacts-002.pack', 6613886, '4937966f81105b48c306a05d76937a3823a2ccfe8fa4fc657d4c261bec21bbf1'],
  ['core-lib/artifacts-003.pack', 6024201, '6b2ea32efe4b89a6049c50507054c8ecb472a084f81029151d3ab14cf8a5cf2c'],
  ['core-lib/artifacts-004.pack', 5725415, '49be717d1cc641abaa5688bd1a72a771548f2af9c27e0132f7886d04e4c8d4c6'],
];

export const runtimeAssets = files.map(([path, bytes, sha256]) => ({path, bytes, sha256}));
export const glueAsset = runtimeAssets.find(asset => asset.path === 'lean.js');
export const wasmAsset = runtimeAssets.find(asset => asset.path === 'lean.wasm.gz');
export const layerAsset = runtimeAssets.find(asset => asset.path === 'core-layer.json');
export const packAssets = runtimeAssets.filter(asset => asset.path.startsWith('core-lib/'));
const libraryBytes = packAssets.reduce((total, item) => total + item.bytes, layerAsset.bytes);
export const runtimeTotals = {wasmBytes: wasmAsset.bytes, libraryBytes, totalBytes: wasmAsset.bytes + libraryBytes};
