using System;
using System.IO;
using System.Collections.Generic;
using System.Linq;

// Deterministic virtual time. No real HTTP, Unity objects or worker threads.
class Plan {
    public sealed class Item {
        public readonly string Id;
        public readonly int Network, Load;
        public readonly bool Root;
        public readonly string[] Deps;
        public bool Required;
        public int Start = -1, VerifiedAt = -1, LoadingAt = -1, ReadyAt = -1;
        public Item(string id, int network, int load, bool root, params string[] deps) {
            if (network<=0 || load<=0) throw new ArgumentOutOfRangeException();
            Id=id; Network=network; Load=load; Root=root; Deps=deps;
        }
        public Item Fresh() => new Item(Id,Network,Load,Root,Deps);
    }
    static void Check(bool ok) { if (!ok) throw new Exception("invariant"); }
    static Dictionary<string,Item> Prepare(Item[] items) {
        var byId=items.ToDictionary(x=>x.Id);
        var done=new HashSet<string>();
        var active=new HashSet<string>();
        void Visit(string id) {
            if (!byId.ContainsKey(id)) throw new InvalidDataException("missing");
            if (done.Contains(id)) return;
            if (!active.Add(id)) throw new InvalidDataException("cycle");
            foreach(var dep in byId[id].Deps) Visit(dep);
            active.Remove(id); done.Add(id);
        }
        foreach(var x in items.Where(x=>x.Root)) Visit(x.Id);
        if(done.Count==0) throw new InvalidDataException("no root");
        foreach(var x in items) x.Required=done.Contains(x.Id);
        foreach(var x in items) Visit(x.Id);
        return byId;
    }

    static bool CanLoad(Item x, int now, Dictionary<string,Item> byId) {
        if (x.LoadingAt >= 0 || x.VerifiedAt < 0 || x.VerifiedAt > now)
            return false;
        foreach (var id in x.Deps) {
            int t = byId[id].ReadyAt;
            if (t < 0 || t > now) return false;
        }
        return true;
    }

    static List<string> results=new List<string>{"case,policy,slots,requiredReady,interactive,allResources,peakSetupPerFrame"};
    static List<string> trace=new List<string>{"case,policy,slots,id,required,deps,networkStart,verified,loadStart,ready"};
    static int Run(string name, Item[] spec, string policy, int slots, bool setup=false) {
        bool serial=policy=="A", barrier=policy=="B", prioritize=policy.StartsWith("D");
        if (serial) slots=1;
        var items=spec.Select(x=>x.Fresh()).ToArray();
        var byId=Prepare(items);
        if (prioritize) items=items.OrderByDescending(x=>x.Required).ToArray();
        int now=0;
        bool Ready(Item x) => x.ReadyAt>=0 && x.ReadyAt<=now;
        bool Downloading(Item x) => x.Start>=0 && x.VerifiedAt>now;
        bool Loading(Item x) => x.LoadingAt>=0 && x.ReadyAt>now;
        while(!items.All(Ready)) {
            int free=slots-items.Count(Downloading);
            if (!serial || items.All(x=>x.Start<0 || Ready(x))) {
                foreach(var x in items.Where(x=>x.Start<0 &&
                  (!serial || x.Deps.All(d=>Ready(byId[d])))).Take(free)) {
                    x.Start=now;
                    x.VerifiedAt=now+x.Network; // includes successful validation
                }
            }
            bool batchReady=items.All(x=>x.VerifiedAt>=0 && x.VerifiedAt<=now);
            bool needCore=items.Any(x=>x.Required && !Ready(x));
            if (!items.Any(Loading) && (!barrier || batchReady)) {
                var next=items.FirstOrDefault(x=>
                    (!prioritize || !needCore || x.Required) && CanLoad(x,now,byId));
                if(next!=null) {
                    next.LoadingAt=now;
                    next.ReadyAt=now+next.Load;
                }
            }
            Check(items.Count(Downloading)<=slots && items.Count(Loading)<=1);
            int nextEvent=items.SelectMany(x=>new[]{x.VerifiedAt,x.ReadyAt})
                .Where(t=>t>now).DefaultIfEmpty(-1).Min();
            if(nextEvent<0) throw new Exception("no progress");
            now=nextEvent;
        }
        foreach(var x in items) {
            Check(x.Start>=0 && x.VerifiedAt<=x.LoadingAt && x.LoadingAt<x.ReadyAt);
            Check(x.Deps.All(d=>byId[d].ReadyAt<=x.LoadingAt));
            trace.Add(string.Join(",",name,policy,slots,x.Id,x.Required,string.Join("|",x.Deps),x.Start,x.VerifiedAt,x.LoadingAt,x.ReadyAt));
        }
        int required=items.Where(x=>x.Required).Max(x=>x.ReadyAt);
        // Independent setup lane. 12 equal 1 ms steps, simulated 16 ms frame starts.
        int interactive=required, peak=0;
        if(setup) {
            int budget=policy=="D" ? 4 : 12;
            int frame=((required+15)/16)*16;
            for(int remaining=12;remaining>0;frame+=16) {
                int performed=Math.Min(budget,remaining);
                peak=Math.Max(peak,performed);
                remaining-=performed;
                interactive=frame+performed;
            }
        }
        string row=string.Join(",",name,policy,slots,required,interactive,now,peak);
        results.Add(row);
        Console.WriteLine(row);
        return interactive;
    }
    static void Reject(string kind,params Item[] list) {
        try{Prepare(list);} catch(InvalidDataException ex) {
            if(ex.Message!=kind) throw;
            Console.WriteLine(kind+" rejected");return;
        }
        throw new Exception("accepted "+kind);
    }
    // Keep Shop last. Vary only the four required entries, including Shared.
    static void SweepOrders(Item[] spec) {
        Prepare(spec);
        var order=spec.Where(x=>x.Required).ToArray();
        var optional=spec.Where(x=>!x.Required).ToArray();
        Check(order.Length==4 && optional.Length==1 && optional[0].Id=="Shop");
        var seen=new HashSet<string>();
        void Visit(int first) {
            if (first==order.Length) {
                string key=string.Join("-",order.Select(x=>x.Id));
                Check(seen.Add(key));
                Run(key,order.Concat(optional).ToArray(),"D",2,true);
                return;
            }
            for(int i=first;i<order.Length;i++) {
                var tmp=order[first]; order[first]=order[i]; order[i]=tmp;
                Visit(first+1);
                tmp=order[first]; order[first]=order[i]; order[i]=tmp;
            }
        }
        Visit(0);
        Check(seen.Count==24);
        File.WriteAllLines("orders.csv",results);
        File.WriteAllLines("order-events.csv",trace);
        Console.WriteLine("24 orders PASS");
    }
    public static void Main(string[] args) {
        var main=new[]{
          new Item("Shop",1600,80,false),new Item("Shared",480,80,false),
          new Item("Hero",320,160,true,"Shared"),new Item("HUD",160,80,true),
          new Item("Map",640,160,true,"Shared")
        };
        if (args.SequenceEqual(new[]{"--orders"})) {
            SweepOrders(main);
            return;
        }
        if (args.Length!=0) throw new ArgumentException("Use no arguments or --orders");
        var first=new[]{
          new Item("X",200,150,true),new Item("Y",500,150,true),new Item("Z",800,150,true)};
        var slow=new[]{
          new Item("Core",300,100,true), new Item("Shop",200,1000,false)};
        var wait=new[]{new Item("Hero",200,100,true,"Common"),new Item("Common",700,100,false)};
        Console.WriteLine(results[0]);
        Check(Run("independent",first,"B",3)==1250);
        Check(Run("independent",first,"C",3)==950);
        foreach(var mode in new[]{"A","B","C","D0","D"}) Run("first_round",main,mode,2,true);
        foreach(int slots in new[]{1,3,4,5}) Run("sweep",main,"D",slots,true);
        Check(Run("inversion",slow,"B",2)==400);
        Check(Run("inversion",slow,"C",2)==1300);
        Check(Run("inversion",slow,"D",2)==400);
        Check(Run("dependency",wait,"B",2)==900);
        Check(Run("dependency",wait,"C",2)==900);
        Reject("cycle",new Item("a",1,1,true,"b"),new Item("b",1,1,false,"a"));
        Reject("missing",new Item("a",1,1,true,"b"));
        File.WriteAllLines("results.csv",results);
        File.WriteAllLines("events.csv",trace);
        Console.WriteLine("PASS");
    }
}
