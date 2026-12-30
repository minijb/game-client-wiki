using System;
using System.Collections.Generic;
using UnityEngine.Pool;

public sealed class IdleTrimPolicy
{
    private bool trimming;

    public int Budget(int idle, int quietFrames)
    {
        if (quietFrames <= 60 || idle <= 40)
        {
            trimming = false;
            return 0;
        }

        if (idle > 100)
            trimming = true;

        return trimming
            ? System.Math.Min(5, idle - 40)
            : 0;
    }
}

// 独立 Mono 计数验证。普通对象退出库存不等于 Unity 实例已经销毁。
internal static class PoolRetention
{
    private static void Check(bool passed, string step)
    {
        if (!passed) throw new InvalidOperationException(step);
    }

    private enum Policy { Keep, Fixed, Delay }

    private static void Repeat(Policy policy, int gap)
    {
        var idle = new Stack<object>();
        var live = new List<object>();
        var trim = new IdleTrimPolicy();
        int created = 0, dropped = 0;
        int first = 0, last = 0;

        Action<int> take = count =>
        {
            for (int i = 0; i < count; i++)
            {
                if (idle.Count > 0) live.Add(idle.Pop());
                else
                {
                    live.Add(new object());
                    created++;
                }
            }
        };

        Action giveBack = () =>
        {
            foreach (var item in live)
            {
                if (policy == Policy.Fixed && idle.Count >= 40) dropped++;
                else idle.Push(item);
            }
            live.Clear();
        };

        take(20);
        giveBack();
        take(500);
        Check(live.Count == 500 && created == 500 && idle.Count == 0, "first wave");
        giveBack();
        for (int frame = 1; frame <= gap; frame++)
        {
            int n = policy == Policy.Delay ? trim.Budget(idle.Count, frame) : 0;
            if (n > 0)
            {
                if (first == 0) first = frame;
                last = frame;
            }
            for (int i = 0; i < n; i++)
            {
                idle.Pop();
                dropped++;
            }
            Check(created == live.Count + idle.Count + dropped, "inventory");
        }

        int before = idle.Count, previous = created;
        take(500);
        int expectedDrops = policy == Policy.Fixed ? 460 :
            policy == Policy.Delay ? Math.Min(460, Math.Max(0, gap - 60) * 5) : 0;
        Check(before == 500 - expectedDrops && dropped == expectedDrops, "trim count");
        Check(created - previous == expectedDrops && live.Count == 500, "second wave");
        Check(created == live.Count + idle.Count + dropped, "inventory after second wave");
        if (policy == Policy.Delay && gap >= 152)
            Check(first == 61 && last == 152, "trim window");

        Console.WriteLine($"{policy} gap={gap} idle={before} drop={dropped} nextCreate={created-previous} trim={first}..{last}");
    }

    private static void CheckThresholds()
    {
        var p = new IdleTrimPolicy();
        Check(p.Budget(100, 61) == 0 && p.Budget(101, 61) == 5, "high water");
        Check(p.Budget(96, 62) == 5, "continue under high water");
        Check(p.Budget(42, 100) == 2 && p.Budget(40, 101) == 0, "low water");
        Check(p.Budget(120, 200) == 5 && p.Budget(85, 0) == 0, "interrupt");
        Check(p.Budget(85, 61) == 0, "restart below high water");
    }

    private static void CheckUnityPool()
    {
        int created = 0, returned = 0, discarded = 0;
        var pool = new ObjectPool<object>(
            createFunc: () => { created++; return new object(); },
            actionOnRelease: item => returned++,
            actionOnDestroy: item => discarded++,
            defaultCapacity: 100, maxSize: 20);

        Action<string> print = phase => Console.WriteLine(
            $"{phase} all={pool.CountAll} active={pool.CountActive} idle={pool.CountInactive} " +
            $"created={created} returnCalls={returned} destroyCalls={discarded}");

        print("init");
        Check(created == 0, "constructor");
        var items = new object[100];
        for (int i = 0; i < items.Length; i++) items[i] = pool.Get();
        print("borrow");
        Check(pool.CountActive == 100 && created == 100, "borrow 100");
        foreach (var item in items) pool.Release(item);
        print("return");
        Check(pool.CountActive == 0 && pool.CountInactive == 20, "idle limit");
        Check(discarded == 80 && returned == 100, "callbacks");
        pool.Clear();
        print("clear");
        Check(discarded == 100 && returned == 100 && pool.CountAll == 0, "clear");

        // 故意复现错误顺序。这一池此后不再参与其他验证。
        var outstanding = pool.Get();
        pool.Clear();
        pool.Release(outstanding);
        print("late");
        Check(pool.CountActive == -1, "late return on 2022.3.25f1c1");

        int count = 0;
        var pre = new ObjectPool<object>(() => { count++; return new object(); },
            collectionCheck: true, maxSize: 100);
        for (int i = 0; i < items.Length; i++) pre.Release(pre.Get());
        Check(count == 1, "serial prewarm");
        Console.WriteLine($"sequential made={count} idle={pre.CountInactive}");
        for (int i = 0; i < items.Length; i++) items[i] = pre.Get();
        foreach (var item in items) pre.Release(item);
        Check(count == 100 && pre.CountInactive == 100, "batch prewarm");
        Console.WriteLine($"holdAll totalMade={count} idle={pre.CountInactive}");

        var old = pre.Get();
        pre.Release(old);
        bool duplicateRejected = false;
        try { pre.Release(old); }
        catch (InvalidOperationException) { duplicateRejected = true; }
        Check(duplicateRejected, "duplicate release");
        var again = pre.Get();
        Check(Object.ReferenceEquals(again, old), "requires reuse of same object");
        pre.Release(old); // 故意模拟第一轮超时绕过业务编号，错误结束第二轮。
        Console.WriteLine($"duplicateRejected={duplicateRejected} staleAccepted={pre.CountActive==0}");
        Check(pre.CountActive == 0, "stale release on 2022.3.25f1c1");

        var list = new List<int>(128) { 1, 2 };
        list.Clear();
        Console.WriteLine($"cleared list count={list.Count} capacity={list.Capacity}");
        Check(list.Count == 0 && list.Capacity == 128, "list capacity");
    }

    public static void Main()
    {
        foreach (int gap in new[] { 30, 180 })
            foreach (Policy policy in new[] { Policy.Keep, Policy.Fixed, Policy.Delay })
                Repeat(policy, gap);
        CheckThresholds();
        CheckUnityPool();
    }
}
