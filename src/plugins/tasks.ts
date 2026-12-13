import type { Disposable } from './api';

// Cooperative cancellation plus a deadline: abandoned async work cannot hold the UI open.
export async function runTask<T>(
        task: (signal: AbortSignal) => Promise<T> | T,
        signals: readonly AbortSignal[],
        timeout = 5000,
): Promise<T> {
        const controller = new AbortController();
        const cleanups: Disposable[] = [];
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
                return await new Promise<T>((resolve, reject) => {
                        const cancel = () => {
                                controller.abort();
                                reject(new Error('插件任务已取消或超时'));
                        };
                        for (const signal of signals) {
                                if (signal.aborted) {
                                        cancel();
                                        return;
                                }
                                signal.addEventListener(
                                        'abort',
                                        cancel,
                                        { once: true }
                                );
                                cleanups.push(() => signal.removeEventListener('abort', cancel));
                        }
                        timer = setTimeout(cancel, timeout);
                        Promise.resolve()
                                .then(() => {
                                        controller.signal.throwIfAborted();
                                        return task(controller.signal);
                                })
                                .then(resolve, reject);
                });
        } finally {
                clearTimeout(timer);
                for (const cleanup of cleanups) cleanup();
        }
}
