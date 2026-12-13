import type { Disposable } from './api';

export class PluginTaskError extends Error {
        readonly reason: 'cancelled' | 'timeout';
        constructor(reason: 'cancelled' | 'timeout') {
                super(
                        reason === 'cancelled'
                                ? '插件任务已取消或超时：取消'
                                : '插件任务已取消或超时：超过期限',
                );
                this.name = 'PluginTaskError';
                this.reason = reason;
        }
}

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
                        const cancel = (reason: 'cancelled' | 'timeout') => {
                                controller.abort();
                                reject(new PluginTaskError(reason));
                        };
                        const abort = () => cancel('cancelled');
                        for (const signal of signals) {
                                if (signal.aborted) {
                                        abort();
                                        return;
                                }
                                signal.addEventListener(
                                        'abort',
                                        abort,
                                        { once: true }
                                );
                                cleanups.push(() => signal.removeEventListener('abort', abort));
                        }
                        timer = setTimeout(() => cancel('timeout'), timeout);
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
