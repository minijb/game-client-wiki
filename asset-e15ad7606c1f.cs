using System;
using Unity.Collections;
using Unity.Entities;
using Unity.Burst;
using Unity.Jobs;
using Unity.Mathematics;
using UnityEngine;

public struct ShotPos : IComponentData { public float3 Value; }
public struct Velocity : IComponentData { public float3 Value; }
public struct Life : IComponentData { public float Left; }
public struct Flying : IComponentData, IEnableableComponent {}
public struct Homing : IComponentData { public Entity Target; }
public struct Hit : IComponentData { public byte Value; }

public static class Motion
{
    public const float Dt = 1f/64f;
    public static void Tick(ref float3 p, ref float3 v, ref float life)
    {
        v.y -= Dt;
        p += v * Dt;
        life -= Dt;
    }
}
public struct Row
{
    public float3 P,V;
    public float Life;
    public static Row Initial(int i) => new Row {
        P = new float3(i%64, i%256-128, i%32),
        V = new float3(i%16, 2, -3), Life=100+i%8
    };
    public void Step() => Motion.Tick(ref P,ref V,ref Life);
}
public struct PlainJob : IJobParallelFor
{
    public NativeArray<Row> Data;
    public void Execute(int i) { var x=Data[i]; x.Step(); Data[i]=x; }
}
[BurstCompile(CompileSynchronously = true)]
public struct FastJob : IJobParallelFor
{
    public NativeArray<Row> Data;
    public void Execute(int i) { var x=Data[i]; x.Step(); Data[i]=x; }
}
[DisableAutoCreation]
public partial struct MainShots : ISystem
{
    public void OnUpdate(ref SystemState state)
    {
        foreach(var (p,v,l) in SystemAPI.Query<RefRW<ShotPos>,RefRW<Velocity>,RefRW<Life>>())
            Motion.Tick(ref p.ValueRW.Value, ref v.ValueRW.Value, ref l.ValueRW.Left);
    }
}
[BurstCompile(CompileSynchronously = true)]
public partial struct TickShots : IJobEntity
{
    public void Execute(ref ShotPos p, ref Velocity v, ref Life l)
        => Motion.Tick(ref p.Value, ref v.Value, ref l.Left);
}
[DisableAutoCreation]
public partial struct JobShots : ISystem
{
    public void OnUpdate(ref SystemState state)
    {
        state.Dependency = new TickShots().ScheduleParallel(state.Dependency);
        state.Dependency.Complete();
    }
}

[BurstCompile(CompileSynchronously = true)]
[WithAll(typeof(Flying))]
public partial struct EndShotJob : IJobEntity
{
    public EntityCommandBuffer.ParallelWriter Ecb;
    public void Execute([ChunkIndexInQuery] int key, Entity e, in Life life, in Hit hit)
    {
        if (hit.Value != 0 || life.Left <= 0)
            Ecb.DestroyEntity(key, e);
    }
}
[DisableAutoCreation]
public partial struct EndShots : ISystem
{
    public void OnUpdate(ref SystemState state)
    {
        var ecb = SystemAPI.GetSingleton<EndSimulationEntityCommandBufferSystem.Singleton>()
            .CreateCommandBuffer(state.WorldUnmanaged);
        state.Dependency = new EndShotJob { Ecb = ecb.AsParallelWriter() }
            .ScheduleParallel(state.Dependency);
    }
}

