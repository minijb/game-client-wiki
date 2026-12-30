using Unity.Burst;
using Unity.Entities;
using Unity.Jobs;
using Unity.Mathematics;
using Unity.Collections;
using UnityEngine;

[DisableAutoCreation]
public partial struct SimpleMove : ISystem
{
    public void OnUpdate(ref SystemState state)
    {
        foreach (var (p, v) in SystemAPI.Query<RefRW<ShotPos>, RefRO<Velocity>>().WithAll<Flying>())
            p.ValueRW.Value += v.ValueRO.Value * Motion.Dt;
    }
}

[BurstCompile]
[WithAll(typeof(Flying))]
public partial struct MoveJob : IJobEntity
{
    public float Dt;
    public void Execute(ref ShotPos p, in Velocity v) => p.Value += v.Value * Dt;
}
[DisableAutoCreation]
public partial struct ThreeModes : ISystem
{
    private int mode;
    public void OnUpdate(ref SystemState state)
    {
        var job = new MoveJob { Dt = Motion.Dt };
        if (mode == 0) job.Run();
        else if (mode == 1) state.Dependency = job.Schedule(state.Dependency);
        else state.Dependency = job.ScheduleParallel(state.Dependency);
        mode++;
    }
}
public static class ExampleProbe
{
    static void Require(bool ok){ if(!ok)throw new System.InvalidOperationException("example"); }
    public static void Go()
    {
        using var w = new World("query");
        var m = w.EntityManager;
        var q=w.GetOrCreateSystem<SimpleMove>();
        var modes=w.GetOrCreateSystem<ThreeModes>();
        var prefab=m.CreateEntity(typeof(Prefab),typeof(ShotPos),typeof(Velocity),typeof(Flying));
        m.SetComponentData(prefab,new Velocity{Value=new float3(8,0,0)});
        var query=m.CreateEntityQuery(typeof(ShotPos),typeof(Velocity),typeof(Flying));
        using (var ecb = new EntityCommandBuffer(Allocator.Temp))
        {
            Entity pending=ecb.Instantiate(prefab);
            ecb.SetComponent(pending, new ShotPos{Value=float3.zero});
            Require(query.CalculateEntityCount()==0);
            ecb.Playback(m);
        }
        Require(query.CalculateEntityCount()==1);
        Entity a;
        using (var matches = query.ToEntityArray(Allocator.Temp)) a = matches[0];
        var b=m.Instantiate(prefab);
        m.AddComponent<Homing>(b);
        var c=m.Instantiate(prefab);
        m.SetComponentEnabled<Flying>(c,false);
        var d=m.CreateEntity(typeof(ShotPos),typeof(Flying));
        for(int i=0;i<4;i++){
            var h=i==0?q:modes;
            h.Update(w.Unmanaged);
            m.CompleteAllTrackedJobs();
            float pos=m.GetComponentData<ShotPos>(a).Value.x;
            Require(pos==0.125f*(i+1)&&pos==m.GetComponentData<ShotPos>(b).Value.x&&m.GetComponentData<ShotPos>(c).Value.x==0&&m.GetComponentData<ShotPos>(d).Value.x==0);
            Debug.Log($"STUDY mode={i} count={query.CalculateEntityCount()} x={pos} homing=same disabled=0 noVelocity=0");
        }
        query.Dispose();
        Debug.Log("STUDY query+ECB.Instantiate and 3 modes PASS");
    }
}
