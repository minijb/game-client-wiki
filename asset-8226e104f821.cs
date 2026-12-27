using System;
using System.Collections.Generic;
using UnityEngine.Pool;

static class PoolPrewarm
{
    static void Prewarm<T>(ObjectPool<T> pool, int count) where T : class
    {
        var held = new List<T>(count);
        try
        {
            for (int i = 0; i < count; i++)
                held.Add(pool.Get());
        }
        finally
        {
            foreach (var item in held)
                pool.Release(item);
        }
    }

    static void Check(string mode, int limit, int newAtPrep, int kept, int extra)
    {
        const int n = 4;
        int created = 0, discarded = 0;
        var pool = new ObjectPool<object>(
            createFunc: () => { created++; return new object(); },
            actionOnDestroy: item => discarded++,
            collectionCheck: true, defaultCapacity: n, maxSize: limit);

        if (mode == "serial")
            for (int i = 0; i < n; ++i) pool.Release(pool.Get());
        else if (mode == "batch")
            Prewarm(pool, n);

        int before = created, idle = pool.CountInactive, active = pool.CountActive;
        int dropped = discarded;
        if (before != newAtPrep || idle != kept || active != 0 ||
            pool.CountAll != kept || dropped != before - kept)
            throw new InvalidOperationException("Preparation counts: " + mode);

        var burst = new object[n];
        for (int i = 0; i < n; ++i) burst[i] = pool.Get();
        int added = created - before;
        if (added != extra || new HashSet<object>(burst).Count != n ||
            pool.CountActive != n || pool.CountInactive != 0)
            throw new InvalidOperationException("Burst counts: " + mode);

        foreach (var item in burst) pool.Release(item);
        if (pool.CountActive != 0 || pool.CountInactive != Math.Min(n, limit))
            throw new InvalidOperationException("Return counts: " + mode);

        Console.WriteLine("{0},{1},{2},{3},{4},{5},{6},{7}", mode, limit,
            before, active, idle, dropped, added, pool.CountInactive);
        pool.Clear();
    }

    static void Main()
    {
        Console.WriteLine("mode,max_size,prep_created,prep_active,prep_idle,prep_discarded,burst_created,final_idle");
        Check("none",   4, 0, 0, 4);
        Check("serial", 4, 1, 1, 3);
        Check("batch",  4, 4, 4, 0);
        Check("batch",  2, 4, 2, 2);
    }
}
