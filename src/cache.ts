import { createClient } from 'redis';
export async function createMetricsCache(url: string) {
  const client = createClient({
    url,
    socket: { connectTimeout: 2000, reconnectStrategy: false },
    disableOfflineQueue: true,
  });
  client.on('error', (e) => console.error('Redis unavailable', e.message));
  await client.connect();
  return {
    async record(name: string) {
      try {
        await client.incr('paygrid:metrics:' + name);
      } catch (e) {
        console.error('Metric write failed', e);
      }
    },
    async close() {
      await client.quit();
    },
  };
}
