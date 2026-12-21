using System.Runtime.CompilerServices;
using System.Runtime.Loader;

internal static class Dependencies
{
    // Resolve before the entry point is JIT-compiled. Never probe the mod directory.
    [ModuleInitializer]
    internal static void Load()
    {
        var args = Environment.GetCommandLineArgs();
        var loader = AssemblyLoadContext.Default;
        loader.LoadFromAssemblyPath(Path.Combine(args[2], "Microsoft.CodeAnalysis.dll"));
        loader.LoadFromAssemblyPath(Path.Combine(args[2], "Microsoft.CodeAnalysis.CSharp.dll"));
        loader.LoadFromAssemblyPath(args[3]);
    }
}
