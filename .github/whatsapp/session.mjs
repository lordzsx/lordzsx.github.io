import { gunzipSync, gzipSync } from 'node:zlib';
import { BufferJSON, initAuthCreds, proto } from 'baileys';

/** The linked device's keys, held in memory and saved as one string. */
export function openSession(saved) {
  const data = saved
    ? JSON.parse(gunzipSync(Buffer.from(saved, 'base64')).toString('utf8'), BufferJSON.reviver)
    : { creds: initAuthCreds(), keys: {} };
  return {
    state: {
      creds: data.creds,
      keys: {
        get(type, ids) {
          const found = {};
          for (const id of ids) {
            const value = data.keys[type]?.[id];
            if (value) found[id] = type === 'app-state-sync-key' ? proto.Message.AppStateSyncKeyData.fromObject(value) : value;
          }
          return found;
        },
        set(changes) {
          for (const [type, entries] of Object.entries(changes)) {
            data.keys[type] ??= {};
            for (const [id, value] of Object.entries(entries)) {
              if (value) data.keys[type][id] = value;
              else delete data.keys[type][id];
            }
          }
        },
      },
    },
    paired: () => !!data.creds.account,
    update: (changes) => Object.assign(data.creds, changes),
    serialize: () => gzipSync(JSON.stringify(data, BufferJSON.replacer)).toString('base64'),
  };
}
