using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using DemandBusLines.Demand;
using DemandBusLines.Network;
using DemandBusLines.Planning;
using Unity.Entities;
using Unity.Mathematics;

namespace DemandBusLines.Diagnostics
{
    internal sealed partial class ReplaySnapshot
    {
        private const int Format = 3;
        private const int MaxCount = 4_000_000;

        internal struct Node
        {
            public float3 Position;
            public int Component;
        }

        internal struct Drive
        {
            public int From, To;
            public float Length, Duration;
            public bool Open, Highway;
        }

        internal struct Walk
        {
            public int From, To;
            public float Length;
        }

        public float Block, Reach, ObservedShare, Scheduled, ObservedWeight, UnroutedWeight;
        public int WalkNodes, Observed, Recorded, RoutablePairs, RoutableObserved;
        public Node[] Nodes;
        public Drive[] Drives;
        public Walk[] Walks;
        public int[] AccessNodes;
        public StreetAccess[] AccessDetails;
        public OdPair[] Pairs;
        public Selection Candidates;

        public void Write(Stream stream)
        {
            using var zipped = new GZipStream(stream, CompressionLevel.Fastest, leaveOpen: true);
            using var writer = new BinaryWriter(zipped);
            writer.Write("DemandBusLines.Replay");
            writer.Write(Format);
            writer.Write(Block);
            writer.Write(Reach);
            writer.Write(ObservedShare);
            writer.Write(Scheduled);
            writer.Write(ObservedWeight);
            writer.Write(Observed);
            writer.Write(Recorded);
            writer.Write(RoutablePairs);
            writer.Write(RoutableObserved);
            writer.Write(UnroutedWeight);
            writer.Write(Nodes.Length);
            foreach (Node node in Nodes)
            {
                WritePosition(writer, node.Position);
                writer.Write(node.Component);
            }
            writer.Write(Drives.Length);
            foreach (Drive drive in Drives)
            {
                writer.Write(drive.From);
                writer.Write(drive.To);
                writer.Write(drive.Length);
                writer.Write(drive.Duration);
                writer.Write(drive.Open);
                writer.Write(drive.Highway);
            }
            writer.Write(WalkNodes);
            writer.Write(Walks.Length);
            foreach (Walk walk in Walks)
            {
                writer.Write(walk.From);
                writer.Write(walk.To);
                writer.Write(walk.Length);
            }
            writer.Write(AccessNodes.Length);
            foreach (int node in AccessNodes) writer.Write(node);
            writer.Write(AccessDetails?.Length ?? 0);
            if (AccessDetails != null)
            foreach (var access in AccessDetails)
            {
                writer.Write(access.Node);
                writer.Write(access.Walk);
                writer.Write((int)access.Kind);
                writer.Write(access.Other);
                writer.Write(access.OtherWalk);
            }
            writer.Write(Pairs.Length);
            foreach (OdPair pair in Pairs)
            {
                writer.Write(pair.Origin.Building.Index);
                WritePosition(writer, pair.Origin.Position);
                writer.Write(pair.Destination.Building.Index);
                WritePosition(writer, pair.Destination.Position);
                writer.Write(pair.Day);
                writer.Write(pair.Night);
                writer.Write(pair.ObservedDay);
                writer.Write(pair.ObservedNight);
                writer.Write(pair.ObservedDayWeight);
                writer.Write(pair.ObservedNightWeight);
            }
            writer.Write(Candidates != null);
            Candidates?.Write(writer);
        }

        public static ReplaySnapshot Read(Stream stream, Func<int, Entity> building)
        {
            using var zipped = new GZipStream(stream, CompressionMode.Decompress, leaveOpen: true);
            using var reader = new BinaryReader(zipped);
            string header = reader.ReadString();
            int version = reader.ReadInt32();
            if (header != "DemandBusLines.Replay" || version < 2 || version > Format)
                throw new InvalidDataException("Unsupported Demand Bus Lines replay format.");
            var snapshot = new ReplaySnapshot
            {
                Block = reader.ReadSingle(), Reach = reader.ReadSingle(), ObservedShare = reader.ReadSingle(),
                Scheduled = reader.ReadSingle(), ObservedWeight = reader.ReadSingle(),
                Observed = reader.ReadInt32(), Recorded = reader.ReadInt32(),
                RoutablePairs = reader.ReadInt32(), RoutableObserved = reader.ReadInt32(), UnroutedWeight = reader.ReadSingle(),
                Nodes = ReadArray(reader, () => new Node { Position = ReadPosition(reader), Component = reader.ReadInt32() }),
                Drives = ReadArray(reader, () => new Drive { From = reader.ReadInt32(), To = reader.ReadInt32(),
                    Length = reader.ReadSingle(), Duration = reader.ReadSingle(), Open = reader.ReadBoolean(), Highway = reader.ReadBoolean() }),
                WalkNodes = reader.ReadInt32(),
                Walks = ReadArray(reader, () => new Walk { From = reader.ReadInt32(), To = reader.ReadInt32(), Length = reader.ReadSingle() }),
                AccessNodes = ReadArray(reader, reader.ReadInt32)
            };
            if (version >= 3)
            {
                snapshot.AccessDetails = ReadArray(reader, () => new StreetAccess(reader.ReadInt32(), reader.ReadSingle(),
                    (AccessKind)reader.ReadInt32(), reader.ReadInt32(), reader.ReadSingle()));
                if (snapshot.AccessDetails.Length != 0 && snapshot.AccessDetails.Length != snapshot.AccessNodes.Length)
                    throw new InvalidDataException("Inconsistent street access table.");
            }
            snapshot.Pairs = ReadArray(reader, () => new OdPair
            {
                Origin = new JourneyEndpoint { Building = building(reader.ReadInt32()), Position = ReadPosition(reader) },
                Destination = new JourneyEndpoint { Building = building(reader.ReadInt32()), Position = ReadPosition(reader) },
                Day = reader.ReadSingle(), Night = reader.ReadSingle(),
                ObservedDay = reader.ReadInt32(), ObservedNight = reader.ReadInt32(),
                ObservedDayWeight = reader.ReadSingle(), ObservedNightWeight = reader.ReadSingle()
            });
            if (reader.ReadBoolean()) snapshot.Candidates = Selection.Read(reader, snapshot.Reach);
            return snapshot;
        }

        private static T[] ReadArray<T>(BinaryReader reader, Func<T> read)
        {
            int count = reader.ReadInt32();
            if (count < 0 || count > MaxCount) throw new InvalidDataException("Invalid replay array length.");
            var items = new T[count];
            for (int i = 0; i < count; i++) items[i] = read();
            return items;
        }

        private static void WritePosition(BinaryWriter writer, float3 value)
        {
            writer.Write(value.x);
            writer.Write(value.y);
            writer.Write(value.z);
        }

        private static float3 ReadPosition(BinaryReader reader) =>
            new float3(reader.ReadSingle(), reader.ReadSingle(), reader.ReadSingle());
    }
}
