import { afterEach, expect, it, vi } from 'vitest';
import { runTask } from './tasks';

afterEach(() => vi.useRealTimers());

it('在实际调度前取消，不会启动插件动作', async () => {
        const controller = new AbortController();
        let started = false;
        const task = runTask(() => {
                started = true;
                return 'executed';
        }, [controller.signal]);
        const rejected = expect(task).rejects.toThrow('取消或超时');
        controller.abort();
        await rejected;
        expect(started).toBe(false);
});

it('超时终止等待并通知任务取消', async () => {
        vi.useFakeTimers();
        let taskSignal: AbortSignal | undefined;
        const task = runTask(
                (signal) => {
                        taskSignal = signal;
                        return new Promise<never>(() => undefined);
                },
                [],
                100,
        );
        const rejected = expect(task).rejects.toThrow('取消或超时');
        await vi.advanceTimersByTimeAsync(100);
        await rejected;
        expect(taskSignal?.aborted).toBe(true);
});
