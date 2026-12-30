using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

// A teaching model, not a Unity capture. Times here are integer seconds.
// Inputs are in topological order. A dependency is a finish-to-start edge.
// Capacity limits are represented only when we explicitly add an edge.
static class PathCheck
{
    sealed class Step
    {
        public readonly string Id;
        public readonly int Duration;
        public readonly string[] Needs;
        public int Start, Finish, Latest;
        public int Slack => Latest - Start;
        public Step(string id, int seconds, params string[] needs)
        {
            Id = id;
            Duration = seconds;
            Needs = needs;
        }
    }

    static void Check(bool value, string context)
    {
        if (!value) throw new InvalidOperationException(context);
    }

    // Every input node must lead to the last node, the chosen milestone.
    static int Solve(Step[] steps)
    {
        var seen = new Dictionary<string,Step>();
        foreach (var step in steps)
        {
            Check(step.Duration >= 0 && step.Needs.All(seen.ContainsKey),
                "Missing or out-of-order predecessor: " + step.Id);
            step.Start = step.Needs.Select(id => seen[id].Finish).DefaultIfEmpty(0).Max();
            step.Finish = step.Start + step.Duration;
            seen.Add(step.Id, step);
        }
        var end = steps.Last();
        end.Latest = end.Start;
        for (int i = steps.Length - 2; i >= 0; --i)
        {
            var step = steps[i];
            var next = steps.Where(s => s.Needs.Contains(step.Id)).ToArray();
            Check(next.Length > 0, "Unrelated to milestone: " + step.Id);
            step.Latest = next.Min(s => s.Latest) - step.Duration;
            Check(step.Slack >= 0, "Negative slack: " + step.Id);
        }
        return end.Finish;
    }

    static void Test(string label, int hero, int map, bool shopBlocks,
                     int expected, string expectedCritical)
    {
        var graph = new List<Step> {
            new Step("A",1), new Step("B",hero,"A"), new Step("C",map,"A"),
            new Step("D",1,"B")
        };
        // G uses the one loading slot right after D. This freezes the observed order.
        if (shopBlocks) graph.Add(new Step("G",4,"D"));
        graph.Add(shopBlocks ? new Step("E",1,"C","G") : new Step("E",1,"C"));
        graph.Add(new Step("F",1,"D","E"));
        int finish = Solve(graph.ToArray());
        var critical = string.Concat(graph.Where(s => s.Slack == 0).Select(s => s.Id));
        Check(finish == expected && critical == expectedCritical, label);
        Console.WriteLine("{0}: finish={1} zeroSlack={2}", label, finish, critical);
        if (label == "base")
        {
            Console.WriteLine("id ES EF LS LF slack");
            foreach (var s in graph)
                Console.WriteLine("{0} {1} {2} {3} {4} {5}", s.Id, s.Start, s.Finish,
                    s.Latest, s.Latest + s.Duration, s.Slack);
        }
    }

    // A missing duration represents a failed attempt. Successful times use nearest rank.
    static void Stats(string label, IEnumerable<int?> attempts, int expectedP95)
    {
        var all = attempts.ToArray();
        var ok = all.Where(t => t.HasValue).Select(t => t.Value).OrderBy(t => t).ToArray();
        int rank = (95 * ok.Length + 99) / 100;
        Check(ok.Length > 0 && ok[rank - 1] == expectedP95, label);
        double median = (ok[(ok.Length - 1) / 2] + ok[ok.Length / 2]) / 2.0;
        Console.WriteLine(string.Format(CultureInfo.InvariantCulture,
            "{0}: attempts={1} ok={2} mean={3:F2} median={4:F1} rank={5} P95={6} failures={7}",
            label, all.Length, ok.Length, ok.Average(), median, rank, ok[rank - 1], all.Length - ok.Length));
    }

    public static void Main()
    {
        Test("base",3,5,false,8,"ACEF");
        Test("faster-hero",1,5,false,8,"ACEF");
        Test("tie",3,3,false,6,"ABCDEF");
        Test("faster-map",3,1,false,6,"ABDF");
        Test("shop-blocks",3,5,true,11,"ABDGEF");
        Test("shop-still-blocks",3,3,true,11,"ABDGEF");
        Stats("group-A", Enumerable.Repeat<int?>(6,90).Concat(Enumerable.Repeat<int?>(8,5))
            .Concat(Enumerable.Repeat<int?>(12,5)), 8);
        Stats("group-B", Enumerable.Repeat<int?>(5,91).Concat(Enumerable.Repeat<int?>(15,7))
            .Concat(Enumerable.Repeat<int?>(null,2)), 15);
        Console.WriteLine("PASS");
    }
}
