using UnityEngine;
using Unity.Entities;
using Unity.Mathematics;

public class ShotAuthoring : MonoBehaviour
{
    public float Speed = 8f;
    public float Seconds = 2f;
    public class ShotBaker : Baker<ShotAuthoring>
    {
        public override void Bake(ShotAuthoring a)
        {
            var e = GetEntity(TransformUsageFlags.None);
            AddComponent(e, new ShotPos { Value = float3.zero });
            AddComponent(e, new Velocity { Value = new float3(a.Speed,0,0) });
            AddComponent(e, new Life { Left=a.Seconds });
            AddComponent<Flying>(e);
            AddComponent<Hit>(e);
        }
    }
}
