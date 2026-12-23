namespace TmlKit.Bridge {
    public static class DevBridge {
        public static void Log(string text) => System.Console.WriteLine("LAB_LINK " + text);
    }
}
namespace LabTick {
    using System;
    using System.IO;
    using System.Linq;
    using System.Text.Json;
    using Terraria;
    using Terraria.ModLoader;
    using TmlKit.Bridge;
    public sealed class LabTickSystem : ModSystem {
        static int Sequence;
        public static bool Ready;
        public override void OnWorldUnload() {
            if(Ready && !string.IsNullOrEmpty(root))File.WriteAllText(Path.Combine(root,"unloaded.txt"),id);
        }
        static string root,id;
        public override void Load() {
            root=Environment.GetEnvironmentVariable("TERRA_PROBE_ROOT");
            id=Environment.GetEnvironmentVariable("TERRA_PROBE_RUN");
            if (!Main.dedServ || string.IsNullOrEmpty(root) || string.IsNullOrEmpty(id)) return;
            if(Path.GetFullPath(Program.SavePath)!=root ||
               Path.GetFullPath(Terraria.ModLoader.ModLoader.ModPath)!=Path.Combine(root,"Mods"))
                throw new Exception("Wrong save path");
            Main.OnTickForThirdPartySoftwareOnly += Pump;
        }
        public override void Unload() { Main.OnTickForThirdPartySoftwareOnly -= Pump; }
        public override void PostWorldLoad() { Ready=true; }
        static void Pump() {
            if(HeadlessLink.Installed) HeadlessLink.KeepAlive();
            if(Main.gameMenu || !Ready) return;
            string request=Path.Combine(root,"cmd"+Sequence+".txt");
            if(!File.Exists(request)) return;
            string cmd=File.ReadAllText(request).Trim();
            if (Sequence == 0 && cmd == "observe")
                File.WriteAllText(Path.Combine(root, "world.json"), JsonSerializer.Serialize(WorldSnapshot.Capture(id)));
            if (cmd=="start") {
                if(Main.player.Any(p=>p!=null && p.active)) throw new Exception("player active");
                if(!HeadlessLink.TryInstall())throw new Exception(HeadlessLink.LastError);
            }
            else if (cmd=="stop") {
                HeadlessLink.Uninstall();
                LabEffect.EffectSystem.RunWorld.Invoke();
            }
            else if (cmd!="observe" && cmd!="save-exit")throw new Exception("bad command");
            var state=new {run=id,sequence=Sequence,command=cmd,world=Main.worldName,
                file=Main.ActiveWorldFileData.Path,link=HeadlessLink.Installed,players=Main.player.Count(p=>p!=null && p.active),
                time=Main.time,server=Main.dedServ,mode=Main.netMode,worldReady=Ready,loaded=Terraria.ModLoader.ModLoader.Mods.Select(m=>m.Name).ToArray()};
            string result=JsonSerializer.Serialize(state);
            string target=Path.Combine(root,"result"+Sequence+".json");
            File.WriteAllText(target+".tmp",result);
            File.Move(target+".tmp",target);
            Console.WriteLine("LAB_RESULT "+result);
            Sequence++;
            if(cmd=="save-exit") {
                Netplay.SaveOnServerExit=true;
                Netplay.Disconnect=true;
            }
        }
    }
}
