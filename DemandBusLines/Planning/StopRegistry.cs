using System;
using DemandBusLines.Network;
using Unity.Collections;
using Unity.Mathematics;

namespace DemandBusLines.Planning
{
    // Stops shared between lines become interchanges. Two lines calling a short walk apart on
    // the same street make passengers walk; calling at the same place makes them transfer.
    // Heading is part of the match so a stop never collapses onto the opposite side of the road.
    public sealed class StopRegistry : IDisposable
    {
        // Stride must exceed the bucket count per axis (map size / bucket size) so a ring search
        // stepping outside the map lands in unused key space instead of another row's bucket.
        private const float BucketSize = 128f;
        private const float WorldHalf = RoadGraph.MapHalfExtent;
        private const int BucketStride = 128;
        private const float MinHeadingDot = 0.7f;

        private NativeHashMap<int, int> _head;
        private NativeList<int> _next;
        private NativeList<RoadsideStop> _entries;

        public StopRegistry()
        {
            _head = new NativeHashMap<int, int>(1024, Allocator.Persistent);
            _next = new NativeList<int>(1024, Allocator.Persistent);
            _entries = new NativeList<RoadsideStop>(1024, Allocator.Persistent);
        }

        public int Count => _entries.Length;

        public void Clear()
        {
            _head.Clear();
            _next.Clear();
            _entries.Clear();
        }

        public void Add(RoadsideStop site)
        {
            int key = BucketKey(site.Position);
            _next.Add(_head.TryGetValue(key, out int head) ? head : -1);
            _head[key] = _entries.Length;
            _entries.Add(site);
        }

        // A corridor that fails to become a line must not leave its stops behind for later
        // lines to co-locate with, so the bucket chains are rebuilt from the surviving entries.
        public void Rollback(int count)
        {
            if (count >= _entries.Length)
            {
                return;
            }
            _entries.ResizeUninitialized(count);
            _next.ResizeUninitialized(count);
            _head.Clear();
            for (int i = 0; i < count; i++)
            {
                int key = BucketKey(_entries[i].Position);
                _next[i] = _head.TryGetValue(key, out int head) ? head : -1;
                _head[key] = i;
            }
        }

        // Returns the closest already-placed stop travelling the same way, or the candidate
        // itself when there is nothing to share.
        public RoadsideStop Snap(RoadsideStop site, float radius)
        {
            float3 position = site.Position;
            int bx = (int)math.floor((position.x + WorldHalf) / BucketSize);
            int bz = (int)math.floor((position.z + WorldHalf) / BucketSize);
            int rings = (int)math.ceil(radius / BucketSize);
            float limit = radius * radius;

            RoadsideStop best = site;
            float bestDistance = limit;
            for (int dz = -rings; dz <= rings; dz++)
            {
                for (int dx = -rings; dx <= rings; dx++)
                {
                    int key = (bx + dx) + (bz + dz) * BucketStride;
                    if (!_head.TryGetValue(key, out int index))
                    {
                        continue;
                    }
                    while (index >= 0)
                    {
                        RoadsideStop entry = _entries[index];
                        float distance = math.distancesq(entry.Position, position);
                        if (entry.Road == site.Road && distance < bestDistance && math.dot(entry.Outward, site.Outward) >= MinHeadingDot)
                        {
                            bestDistance = distance;
                            best = entry;
                        }
                        index = _next[index];
                    }
                }
            }
            return best;
        }

        private static int BucketKey(float3 position)
        {
            int bx = (int)math.floor((position.x + WorldHalf) / BucketSize);
            int bz = (int)math.floor((position.z + WorldHalf) / BucketSize);
            return bx + bz * BucketStride;
        }

        public void Dispose()
        {
            _head.Dispose();
            _next.Dispose();
            _entries.Dispose();
        }
    }
}
