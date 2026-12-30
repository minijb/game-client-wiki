using System;
using System.Collections.Generic;

public sealed class StartupTrace
{
    readonly Func<double> nowMs;
    readonly double origin;
    public readonly List<(string name, double ms)> Events =
        new List<(string, double)>(64);

    public StartupTrace(Func<double> clockMs)
    {
        nowMs = clockMs;
        origin = nowMs();
    }
    public void Mark(string name) => Events.Add((name, nowMs() - origin));

    // Main thread only. Run once per frame, for independent small steps.
    public int Pump(Queue<Action> work, double budgetMs, int maxSteps)
    {
        double start = nowMs();
        int count = 0;
        while (work.Count > 0 && count < maxSteps && nowMs() - start < budgetMs)
        {
            work.Dequeue().Invoke();
            count++;
        }
        return count;
    }
}
