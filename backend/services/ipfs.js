// backend/services/ipfs.js
// CommonJS file that dynamically imports the ESM ipfs-http-client module.
// This avoids "exports not defined" issues when the package is ESM-only.
const IPFS_API = process.env.IPFS_API || 'http://127.0.0.1:5001';

let clientPromise = null;

async function getClient() {
  if (clientPromise) return clientPromise;

  clientPromise = (async () => {
    try {
      // dynamic import works in CommonJS files.
      const mod = await import('ipfs-http-client');
      // mod.create is the factory function
      const create = mod.create ?? mod.default?.create ?? mod.default ?? mod;
      const client = create({ url: IPFS_API });
      console.log('✅ IPFS client created for', IPFS_API);
      return client;
    } catch (err) {
      console.error('❌ Failed to import ipfs-http-client dynamically:', err.message || err);
      throw err;
    }
  })();

  return clientPromise;
}

/**
 * uploadJsonToIpfs(jsonObj) -> returns CID string (e.g. "Qm...")
 */
async function uploadJsonToIpfs(jsonObj) {
  const c = await getClient();
  const buffer = Buffer.from(JSON.stringify(jsonObj));
  // ipfs-http-client .add returns an AsyncIterable or result depending on version; handle both
  const result = await c.add(buffer, { pin: true });
  // result may be an object with cid, or an iterable — normalize:
  if (result && typeof result === 'object' && (result.cid || result.path)) {
    return result.cid ? result.cid.toString() : result.path;
  }
  // if an async iterable was returned (older/newer versions), get first entry
  if (Symbol.asyncIterator in Object(result)) {
    for await (const entry of result) {
      if (entry && (entry.cid || entry.path)) {
        return entry.cid ? entry.cid.toString() : entry.path;
      }
    }
  }
  throw new Error('Unexpected result from ipfs.add: ' + JSON.stringify(result));
}

module.exports = { uploadJsonToIpfs, getClient };
