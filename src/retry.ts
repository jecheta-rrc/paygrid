export async function retry<T>(operation: () => Promise<T>, attempts = 4, delay = 100): Promise<T> {
  if (!Number.isInteger(attempts) || attempts < 1) throw new Error('INVALID_ATTEMPTS');
  for (let i = 0; ; i++) {
    try {
      return await operation();
    } catch (e) {
      if (i + 1 >= attempts) throw e;
      await new Promise((resolve) => setTimeout(resolve, delay * 2 ** i));
    }
  }
}
