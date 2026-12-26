using System;
using System.IO;
using System.Collections.Generic;
using Colossal.UI;
using Game.Prefabs;
using Game.SceneFlow;
using Game.UI;
using Game.UI.Thumbnails;
using Unity.Entities;

namespace DemandBusLines.UI
{
    internal static class ModelArtwork
    {
        private static readonly int[] Resolutions = { 256, 128, 512, 64 };

        // A cover belongs to a package, not a particular vehicle. Only mount
        // its local metadata folder. Never expose the mod root or arbitrary URLs.
        private static readonly Dictionary<string,string> Hosts =
            new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
        private static int _nextHost;

        internal static void ClearHosts()
        {
            foreach (var entry in Hosts)
            {
                try { UIManager.defaultUISystem?.RemoveHostLocation(entry.Value,entry.Key); }
                catch(Exception e) { ModEntry.Log.Warn("Bus cover cleanup: "+e.Message); }
            }
            Hosts.Clear();
        }

        internal static (bool Subscribed, string Package) Source(PrefabSystem prefabs, Entity entity)
        {
            if (prefabs == null || !prefabs.TryGetPrefab<PrefabBase>(entity, out var asset) ||
                !asset.isSubscribedMod || asset.asset == null) return (false, null);
            try
            {
                var meta = asset.asset.GetMeta();
                return (true, string.IsNullOrWhiteSpace(meta.displayName) ? null : meta.displayName);
            }
            catch (Exception)
            {
                return (true, null);
            }
        }

        internal static string VehicleCover(PrefabSystem prefabs,Entity entity)
        {
            try
            {
                if (prefabs == null || !prefabs.TryGetPrefab<PrefabBase>(entity,out var model) ||
                    !model.isSubscribedMod || model.asset == null) return null;
                var meta = model.asset.GetMeta();
                var folder = CoverFolder(meta.path,meta.platformID);
                if (folder==null) return null;
                if (!Hosts.TryGetValue(folder,out var host))
                {
                    host="demandbuslines-cover-"+(++_nextHost);
                    UIManager.defaultUISystem.AddHostLocation(host,folder,false);
                    Hosts.Add(folder,host);
                    ModEntry.Log.Info($"Bus cover registered for {model.name} ({meta.platformID}).");
                }
                return "coui://"+host+"/thumbnail.png";
            }
            catch(Exception e) { ModEntry.Log.Warn("Bus cover unavailable: "+e.Message); return null; }
        }

        internal static string CoverFolder(string packagePath,string platformId)
        {
            if(string.IsNullOrWhiteSpace(packagePath)||!Path.IsPathRooted(packagePath))return null;
            for(var dir=Directory.GetParent(packagePath);dir!=null;dir=dir.Parent)
            {
                if(!string.Equals(dir.Parent?.Name,"pdx_mods",StringComparison.OrdinalIgnoreCase))continue;
                var id=dir.Name.Split('_')[0];
                if(!long.TryParse(id,out _)||(!string.IsNullOrEmpty(platformId)&&platformId!=id))return null;
                var folder=Path.Combine(dir.FullName,".metadata");
                var image=new FileInfo(Path.Combine(folder,"thumbnail.png"));
                if(!image.Exists||image.Length==0||image.Length>16*1024*1024)return null;
                if((File.GetAttributes(folder)&FileAttributes.ReparsePoint)!=0||
                   (image.Attributes&FileAttributes.ReparsePoint)!=0)return null;
                return folder;
            }
            return null;
        }

        // ThumbnailCamera uses an atlas keyed by name and exact pixel size.
        // A modded UIObject may instead point to a separate assetdb texture.
        internal static void Resolve(PrefabSystem prefabs, Entity entity, out string thumbnail, out string icon)
        {
            thumbnail = icon = null;
            try
            {
                if (prefabs == null || !prefabs.TryGetPrefab<PrefabBase>(entity, out var asset)) return;
                try { icon = ImageSystem.GetIcon(asset); }
                catch (Exception ex) { ModEntry.Log.Warn($"Missing menu icon on {entity}: {ex.Message}"); }
                var game = GameManager.instance;
                var atlas = game?.thumbnailCache;
                if (atlas == null || game.configuration.noThumbnails) return;
                foreach (int size in Resolutions)
                {
                    var key = new ThumbnailCache.ThumbnailKey(asset.name, size, size);
                    if (atlas.GetCachedThumbnail(key)?.status != ThumbnailCache.Status.Ready) continue;
                    thumbnail = $"{asset.thumbnailUrl}?width={size}&height={size}";
                    return;
                }
            }
            catch (Exception ex) { ModEntry.Log.Warn($"Preview unavailable for {entity}: {ex.Message}"); }
        }
    }
}
