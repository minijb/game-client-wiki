using System;
using System.Collections.Generic;
using System.IO;
using Unity.Burst;
using Unity.Collections;
using Unity.Entities;
using Unity.Jobs;
using Unity.Jobs.LowLevel.Unsafe;
using Unity.Mathematics;
using UnityEngine;
using SW=System.Diagnostics.Stopwatch;
using Debug=UnityEngine.Debug;

[DefaultExecutionOrder(-20000)]
public class Bench : MonoBehaviour
{
    const int N=10000, Warm=48, Samples=128;
    readonly string[] order={"ABCDEF","BCDEFA","CDEFAB","DEFABC","EFABCD","FABCDE"};
    int run=-1, frame; char group; bool ready; long start; long alloc;
    BulletBehaviour[] obj; GameObject parent;
    Row[] data; NativeArray<Row> native;
    World world; SystemHandle sys; NativeArray<Entity> es;
    List<string> raw=new List<string>(6000);
    string Out(string name)=>Path.Combine(Application.dataPath,"..",name);
    void Start(){
        QualitySettings.vSyncCount=0;
        Application.targetFrameRate=-1;
        gameObject.AddComponent<BenchEnd>().Owner=this;
        Debug.Log("STUDY "+Application.unityVersion+" threads="+JobsUtility.JobWorkerCount+" burst="+BurstCompiler.IsEnabled+" timer="+SW.Frequency);
        try { CheckEcb(); }catch(Exception e){Fail(e);}
        raw.Add("run,group,frame,ticks,allocated");
    }
    static void Test(bool b){if(!b) throw new Exception("validation");}
    public static void CheckEcb()
    {
        using var w=new World("isolated");
        var m=w.EntityManager;
        var end=w.GetOrCreateSystemManaged<EndSimulationEntityCommandBufferSystem>();
        var clean=w.GetOrCreateSystem<EndShots>();
        var a=m.CreateArchetype(typeof(ShotPos),typeof(Velocity),typeof(Life),typeof(Flying),typeof(Hit));
        var x=m.CreateEntity(a);
        var y=m.CreateEntity(a);
        var z=m.CreateEntity(a);
        m.SetComponentData(x,new Hit{Value=1});
        m.SetComponentData(y,new Life{Left=3});
        var q=m.CreateEntityQuery(typeof(Flying),typeof(Life));
        Test(q.CalculateEntityCount()==3);
        m.SetComponentEnabled<Flying>(z,false);
        Test(q.CalculateEntityCount()==2 && m.HasComponent<Flying>(z));
        var old=m.GetChunk(y);
        m.AddComponent<Homing>(y);
        Test(!old.Equals(m.GetChunk(y))&&q.CalculateEntityCount()==2);
        clean.Update(w.Unmanaged);
        m.CompleteAllTrackedJobs();
        Test(m.Exists(x));
        end.Update();
        Test(!m.Exists(x)&&m.Exists(y)&&m.Exists(z)&&q.CalculateEntityCount()==1);
        var next=m.CreateEntity(a);
        Test(!m.Exists(x));
        Debug.Log($"STUDY ecb=ok 3->2->1 old={x.Index}:{x.Version} next={next.Index}:{next.Version} newChunk=True");
        q.Dispose();
    }
    void Fail(Exception e){ready=false;enabled=false;Debug.LogError("STUDY FAIL "+group+" "+e);Application.Quit(4);}
    void Setup()
    {
        run++;
        if(run==36){
            File.WriteAllLines(Out("six.csv"),raw);
            Debug.Log("STUDY DONE "+(raw.Count-1));enabled=false;Application.Quit(0);return;
        }
        group=order[run/6][run%6];
        frame=0;
        if(group=='A'){
            parent=new GameObject("bullets");obj=new BulletBehaviour[N];
            for(int i=0;i<N;i++){var o=new GameObject();o.transform.SetParent(parent.transform,false);obj[i]=o.AddComponent<BulletBehaviour>();obj[i].Data=Row.Initial(i);}
        }else if(group=='B'){
            data=new Row[N];for(int i=0;i<N;i++)data[i]=Row.Initial(i);
        }else if(group=='C'||group=='D'){
            native=new NativeArray<Row>(N,Allocator.Persistent);
            for(int i=0;i<N;i++)native[i]=Row.Initial(i);
        }else{
            world=new World("step");
            sys=group=='E'?world.GetOrCreateSystem<MainShots>():world.GetOrCreateSystem<JobShots>();
            var m=world.EntityManager;
            var a=m.CreateArchetype(typeof(ShotPos),typeof(Velocity),typeof(Life));
            es=new NativeArray<Entity>(N,Allocator.Persistent);
            m.CreateEntity(a,es);
            for(int i=0;i<N;i++){
                var r=Row.Initial(i);var e=es[i];
                m.SetComponentData(e,new ShotPos{Value=r.P});m.SetComponentData(e,new Velocity{Value=r.V});m.SetComponentData(e,new Life{Left=r.Life});
            }
            if(run<6)Debug.Log("STUDY chunk capacity="+m.GetChunk(es[0]).Capacity);
        }
        GC.Collect();ready=true;
    }
    void Close(){
        for(int i=0;i<N;i++){
            var expected=Row.Initial(i);
            for(int j=0;j<Warm+Samples;j++)expected.Step();
            Row r;
            if(group=='A')r=obj[i].Data;
            else if(group=='B')r=data[i];
            else if(group=='C'||group=='D')r=native[i];
            else {var m=world.EntityManager;var e=es[i]; r=new Row{P=m.GetComponentData<ShotPos>(e).Value,V=m.GetComponentData<Velocity>(e).Value,Life=m.GetComponentData<Life>(e).Left};}
            if(!math.all(r.P==expected.P)||!math.all(r.V==expected.V)||r.Life!=expected.Life)throw new Exception($"mismatch run={run} i={i} left={r.Life} expected={expected.Life}");
        }
        if(group=='A'){parent.SetActive(false);Destroy(parent);obj=null;}
        if(group=='B')data=null;
        if(group=='C'||group=='D')native.Dispose();
        if(group=='E'||group=='F'){es.Dispose();world.Dispose();}
        Debug.Log("STUDY checked "+run+" "+group);
    }
    void Update(){
        if(!ready)return;
        try{
            alloc=GC.GetAllocatedBytesForCurrentThread();
            start=SW.GetTimestamp();
            switch(group){
                case 'B':var r=data;for(int i=0;i<r.Length;i++)r[i].Step();break;
                case 'C':new PlainJob{Data=native}.Schedule(N,128).Complete();break;
                case 'D':new FastJob{Data=native}.Schedule(N,128).Complete();break;
                case 'E':case 'F':sys.Update(world.Unmanaged);break;
            }
        }catch(Exception e){Fail(e);}
    }
    public void End(){
        if(!enabled)return;
        try{
            if(!ready){Setup();return;}
            long ticks=SW.GetTimestamp()-start;
            long bytes=GC.GetAllocatedBytesForCurrentThread()-alloc;
            if(frame>=Warm)raw.Add($"{run},{group},{frame-Warm},{ticks},{bytes}");
            if(++frame==Warm+Samples){ready=false;Close();}
        }catch(Exception e){Fail(e);}
    }
}
[DefaultExecutionOrder(20000)]
public class BenchEnd : MonoBehaviour
{
    public Bench Owner;void Update(){Owner.End();}
}
public class BulletBehaviour : MonoBehaviour
{
    public Row Data;
    void Update(){Data.Step();}
}
