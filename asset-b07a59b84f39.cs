using System;
using System.Threading;
using System.Threading.Tasks;

// Independent model, no DNS or socket calls. Ordering is forced by gates.
static class LateResult
{
    static void Check(bool ok, string reason)
    {
        if (!ok) throw new InvalidOperationException(reason);
    }

    static void BeforeReturn()
    {
        using var cts = new CancellationTokenSource();
        using var inside = new ManualResetEventSlim();
        using var release = new ManualResetEventSlim();
        var source = new TaskCompletionSource<int>(TaskCreationOptions.RunContinuationsAsynchronously);
        int registrations = 0;
        bool returned = false, inline = false;

        Task<int> Start()
        {
            inside.Set();
            Check(release.Wait(5000), "test gate timeout");
            return source.Task;
        }

        var caller = Task.Run(() =>
        {
            var pending = Start();
            returned = true;
            int owner = Environment.CurrentManagedThreadId;
            using var reg = cts.Token.Register(() =>
            {
                inline = owner == Environment.CurrentManagedThreadId;
                Interlocked.Increment(ref registrations);
            });
            Check(inline && registrations == 1, "callback did not run before Register returned");
            try { pending.Wait(cts.Token); throw new InvalidOperationException("wait succeeded"); }
            catch (OperationCanceledException) { /* the caller stopped waiting */ }
        });

        Check(inside.Wait(5000), "worker did not start");
        cts.Cancel();
        Check(!returned && registrations == 0, "unexpected return before gate opened");
        Console.WriteLine("A1 canceled=True returned=False callbacks=0");
        release.Set();
        caller.GetAwaiter().GetResult();
        Check(!source.Task.IsCompleted, "operation completed early");
        Console.WriteLine("A2 register_inline=True wait=canceled underlying=pending");
        source.SetResult(7);
        Console.WriteLine($"A3 late_result={source.Task.Result}");
    }

    static void Publish(bool checkFirst)
    {
        // Deliberate single-thread schedule. Observe the slot at each write.
        int current = 8, active = 8, stale = 7;
        bool exposed = false;
        void Write(int value)
        {
            active = value;
            exposed |= active != current;
        }
        if (!checkFirst) Write(stale);
        bool rejected = stale != current;
        if (checkFirst && !rejected) Write(stale);
        Check(rejected && exposed == !checkFirst, "unexpected publication");
        Console.WriteLine($"B check_first={checkFirst} rejected={rejected} stale_visible={exposed} slot={active}");
    }

    static void Watchdog(bool resetFirst)
    {
        long start = 0, now = 13001;
        bool Expired() => now - start > 13000;
        Check(Expired(), "schedule");
        if (resetFirst) start = now;
        bool escaped = Expired(); // simulate a guard that reads the clock again
        if (escaped) start = now;
        Check(escaped != resetFirst, "unexpected guard result");
        Console.WriteLine($"C reset_first={resetFirst} escape_allowed={escaped}");
    }

    static void Main()
    {
        Console.WriteLine($"runtime={Environment.Version} os={Environment.OSVersion} arch={System.Runtime.InteropServices.RuntimeInformation.ProcessArchitecture}");
        BeforeReturn();
        Publish(false);
        Publish(true);
        Watchdog(true);
        Watchdog(false);
        Console.WriteLine("PASS: modeled cases only. No Unity or network I/O.");
    }
}
