using System;
using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Numerics;
using System.IO;
using System.Runtime.CompilerServices;
class Layout
{
    const float D = 1f/64;
    static readonly Vector3 A = new Vector3(0, -1f, 0);
    sealed class Item { public Vector3 P,V; public float Life; }
    struct Row { public Vector3 P,V; public float Life; }
    static Item[] objects;
    static Row[] rows;
    static Vector3[] p,v;
    static float[] life;
    static int n;
    static void Allocate(int count) {
        n=count; objects=new Item[n]; rows=new Row[n]; p=new Vector3[n];v=new Vector3[n];life=new float[n];
        for(int i=0;i<n;i++) objects[i]=new Item();
    }
    static void Reset(int g){
        for(int i=0;i<n;i++){
            Vector3 a=new Vector3(i%64,(i%256)-128,i%32), b=new Vector3(i%16,2,-3);
            float t=100+(i%8);
            if(g==0){ objects[i].P=a;objects[i].V=b;objects[i].Life=t; }
            if(g==1) rows[i]=new Row{P=a,V=b,Life=t};
            if(g==2){p[i]=a;v[i]=b;life[i]=t;}
        }
    }
    [MethodImpl(MethodImplOptions.NoInlining)]
    static void Step(int g,bool full){
        if(!full) {
            if(g==0){var x=objects;for(int i=0;i<x.Length;i++)x[i].Life-=D;}
            if(g==1){var x=rows;for(int i=0;i<x.Length;i++)x[i].Life-=D;}
            if(g==2){var x=life;for(int i=0;i<x.Length;i++)x[i]-=D;}
        } else {
            if(g==0){var x=objects;for(int i=0;i<x.Length;i++){var b=x[i];b.V+=A*D;b.P+=b.V*D;b.Life-=D;}}
            if(g==1){var x=rows;for(int i=0;i<x.Length;i++){ref var b=ref x[i];b.V+=A*D;b.P+=b.V*D;b.Life-=D;}}
            if(g==2){var x=p;var y=v;var z=life;for(int i=0;i<x.Length;i++){y[i]+=A*D;x[i]+=y[i]*D;z[i]-=D;}}
        }
    }
    static void Verify(int steps,bool full){
        for(int i=0;i<n;i++){
            var o=objects[i];ref var r=ref rows[i];
            if(o.P!=r.P||o.P!=p[i]||o.V!=r.V||o.V!=v[i]||o.Life!=r.Life||o.Life!=life[i]||o.Life!=100+(i%8)-steps*D)throw new Exception("diverged "+i);
        }
        var sample=objects[0];
        var expected=new Vector3(0,-128,0);var speed=new Vector3(0,2,-3);
        if(full) for(int i=0;i<steps;i++){speed+=A*D;expected+=speed*D;}
        if(sample.P!=expected||sample.V!=speed)throw new Exception("sample");
    }
    static void Main(){
        CultureInfo.CurrentCulture=CultureInfo.InvariantCulture;
        Console.WriteLine($"{RuntimeInformation.FrameworkDescription} {RuntimeInformation.ProcessArchitecture} vector={Vector.IsHardwareAccelerated} row={Unsafe.SizeOf<Row>()} ticks={Stopwatch.Frequency} OS={RuntimeInformation.OSDescription}");
        using var f=new StreamWriter("raw.csv");
        f.WriteLine("count,work,round,order,layout,steps,msPerStep,allocated,gc");
        string[] names={"Class","AoS","SoA"}; string[] order={"012","120","201","210","102","021"};
        foreach(int count in new[]{10000,200000}){
            Allocate(count);
            foreach(bool full in new[]{false,true}){
                string work=full?"all":"life";
                int steps=2000000/n;
                for(int g=0;g<3;g++){ Reset(g); for(int w=0;w<steps;w++) Step(g,full); }
                Verify(steps,full);GC.Collect();GC.WaitForPendingFinalizers();GC.Collect();
                for(int round=0;round<18;round++){
                    string perm=order[round%6];
                    for(int k=0;k<3;k++){
                        int g=perm[k]-'0';Reset(g);
                        int before=GC.CollectionCount(0);long alloc=GC.GetAllocatedBytesForCurrentThread();
                        long start=Stopwatch.GetTimestamp();
                        for(int s=0;s<steps;s++)Step(g,full);
                        long end=Stopwatch.GetTimestamp();
                        alloc=GC.GetAllocatedBytesForCurrentThread()-alloc;
                        double ms=(end-start)*1000.0/Stopwatch.Frequency/steps;
                        f.WriteLine($"{n},{work},{round},{k},{names[g]},{steps},{ms:R},{alloc},{GC.CollectionCount(0)-before}");
                    }
                    Verify(steps,full);
                }
                Console.WriteLine($"{n} {work} x{steps} x18 all fields OK");
            }
        }
    }
}
