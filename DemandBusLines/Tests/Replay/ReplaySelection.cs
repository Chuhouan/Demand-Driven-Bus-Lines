using System.IO;
using DemandBusLines.Planning;
using Unity.Mathematics;

namespace DemandBusLines.Diagnostics
{
    internal sealed partial class ReplaySnapshot
    {
        internal struct Site
        {
            public int Road, Link;
            public float Fraction;
            public float3 Position, Outward;
        }

        internal sealed class Selection
        {
            public NetworkScale Scale;
            public int Requested, Target, MaxBackbone, MaxFeeder, MaxExpress;
            public int MinStops, MaxStops, FeederMinStops;
            public float Detour, Overlap, Interval, Dwell;
            public bool TimeOfDayFleet;
            public int ExpectedLines, ExpectedObserved, ExpectedPairs;
            public float ExpectedWeighted;
            public PlannedLine[] Lines;
            public Site[] Sites;
            public int[] Hubs;

            public void Write(BinaryWriter writer)
            {
                writer.Write(Scale.StopSpacing); writer.Write(Scale.TransferSnap);
                writer.Write(Scale.ChainBudget); writer.Write(Scale.TransferWalk); writer.Write(Scale.DirectOnly);
                writer.Write(Requested); writer.Write(Target);
                writer.Write(MaxBackbone); writer.Write(MaxFeeder); writer.Write(MaxExpress);
                writer.Write(MinStops); writer.Write(MaxStops); writer.Write(FeederMinStops);
                writer.Write(Detour); writer.Write(Overlap); writer.Write(Interval); writer.Write(Dwell);
                writer.Write(TimeOfDayFleet);
                writer.Write(ExpectedLines); writer.Write(ExpectedObserved); writer.Write(ExpectedPairs); writer.Write(ExpectedWeighted);
                writer.Write(Lines.Length);
                foreach (PlannedLine line in Lines)
                {
                    writer.Write(line.FirstStop); writer.Write(line.StopCount); writer.Write(line.Flow);
                    writer.Write(line.RunningDuration); writer.Write(line.Span);
                    writer.Write(line.Feeder); writer.Write(line.Express); writer.Write(line.Connector);
                    writer.Write(line.ServiceGroup); writer.Write(line.DayBuses); writer.Write(line.NightBuses);
                    writer.Write(line.CoverageIndex); writer.Write(line.DemandRoute);
                    RoutedTrip trip = line.AnchorTrip;
                    writer.Write(trip.From); writer.Write(trip.To); writer.Write(trip.Observed); writer.Write(trip.Component);
                    writer.Write(trip.Day); writer.Write(trip.Night); writer.Write(trip.DirectLength);
                    writer.Write(trip.OriginAccess); writer.Write(trip.DestinationAccess);
                }
                writer.Write(Sites.Length);
                foreach (Site site in Sites)
                {
                    writer.Write(site.Road); writer.Write(site.Link); writer.Write(site.Fraction);
                    WritePosition(writer, site.Position); WritePosition(writer, site.Outward);
                }
                writer.Write(Hubs.Length);
                foreach (int node in Hubs) writer.Write(node);
            }

            public static Selection Read(BinaryReader reader, float reach) => new Selection
            {
                Scale = new NetworkScale
                {
                    Reach = reach, StopSpacing = reader.ReadSingle(), TransferSnap = reader.ReadSingle(),
                    ChainBudget = reader.ReadSingle(), TransferWalk = reader.ReadSingle(), DirectOnly = reader.ReadBoolean()
                },
                Requested = reader.ReadInt32(), Target = reader.ReadInt32(),
                MaxBackbone = reader.ReadInt32(), MaxFeeder = reader.ReadInt32(), MaxExpress = reader.ReadInt32(),
                MinStops = reader.ReadInt32(), MaxStops = reader.ReadInt32(), FeederMinStops = reader.ReadInt32(),
                Detour = reader.ReadSingle(), Overlap = reader.ReadSingle(), Interval = reader.ReadSingle(), Dwell = reader.ReadSingle(),
                TimeOfDayFleet = reader.ReadBoolean(),
                ExpectedLines = reader.ReadInt32(), ExpectedObserved = reader.ReadInt32(),
                ExpectedPairs = reader.ReadInt32(), ExpectedWeighted = reader.ReadSingle(),
                Lines = ReadArray(reader, () => new PlannedLine
                {
                    FirstStop = reader.ReadInt32(), StopCount = reader.ReadInt32(), Flow = reader.ReadSingle(),
                    RunningDuration = reader.ReadSingle(), Span = reader.ReadSingle(),
                    Feeder = reader.ReadBoolean(), Express = reader.ReadBoolean(), Connector = reader.ReadBoolean(),
                    ServiceGroup = reader.ReadInt32(), DayBuses = reader.ReadInt32(), NightBuses = reader.ReadInt32(),
                    CoverageIndex = reader.ReadInt32(), DemandRoute = reader.ReadBoolean(),
                    AnchorTrip = new RoutedTrip {
                        From = reader.ReadInt32(), To = reader.ReadInt32(), Observed = reader.ReadInt32(), Component = reader.ReadInt32(),
                        Day = reader.ReadSingle(), Night = reader.ReadSingle(), DirectLength = reader.ReadSingle(),
                        OriginAccess = reader.ReadSingle(), DestinationAccess = reader.ReadSingle()
                    }
                }),
                Sites = ReadArray(reader, () => new Site {
                    Road = reader.ReadInt32(), Link = reader.ReadInt32(), Fraction = reader.ReadSingle(),
                    Position = ReadPosition(reader), Outward = ReadPosition(reader)
                }),
                Hubs = ReadArray(reader, reader.ReadInt32)
            };
        }
    }
}
