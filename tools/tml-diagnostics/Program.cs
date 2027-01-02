using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using System.Text.Json;
using System.Text.RegularExpressions;

// Only parse text. No project build, analyzers or mod assemblies are involved.
var root = args[0];
var mod = Path.GetFileName(root);
var files = JsonSerializer.Deserialize<string[]>(File.ReadAllText("files.json"));
var warnings = new List<string>();
var itemBindings = new List<object>();
void ItemBinding(ClassDeclarationSyntax cls, string key)
{
    // Keep only unambiguous registrations local to this item.
    var nodes = cls.DescendantNodes(n => n == cls || n is not TypeDeclarationSyntax).ToArray();
    var flags = nodes.OfType<AssignmentExpressionSyntax>()
        .Where(a => a.Left is ElementAccessExpressionSyntax).ToArray();
    bool? Flag(string name)
    {
        var matches = flags.Where(a => a.Left is ElementAccessExpressionSyntax index &&
            index.Expression is MemberAccessExpressionSyntax member && member.Name.Identifier.ValueText == name &&
            index.ArgumentList.Arguments.Count == 1 && index.ArgumentList.Arguments[0].Expression.ToString() == "Type").ToArray();
        if (matches.Length == 0) return false;
        return matches.Length == 1 && matches[0].Right is LiteralExpressionSyntax literal &&
            literal.Token.Value is bool value ? value : null;
    }
    int? Number(ExpressionSyntax expr)
    {
        if (expr is IdentifierNameSyntax id)
        {
            var fields = cls.Members.OfType<FieldDeclarationSyntax>()
                .Where(f => f.Modifiers.Any(SyntaxKind.ConstKeyword) || f.Modifiers.Any(SyntaxKind.ReadOnlyKeyword))
                .SelectMany(f => f.Declaration.Variables).Where(v => v.Identifier.ValueText == id.Identifier.ValueText).ToArray();
            if (fields.Length != 1 || fields[0].Initializer == null) return null;
            expr = fields[0].Initializer.Value;
        }
        return expr is LiteralExpressionSyntax literal && literal.Token.Value is int value ? value : null;
    }
    var registrations = nodes.OfType<InvocationExpressionSyntax>().Where(call =>
        call.Expression is MemberAccessExpressionSyntax member && member.Name.Identifier.ValueText == "RegisterItemAnimation").ToArray();
    if (Flag("IsFood") is not bool food || Flag("AnimatesAsSoul") is not bool world) return;
    if (registrations.Length == 0)
    {
        itemBindings.Add(new { key, kind = food ? "food" : "static" });
        return;
    }
    if (registrations.Length != 1) return;
    var args = registrations[0].ArgumentList.Arguments;
    if (args.Count != 2 || args[0].Expression.ToString() != "Type" ||
        args[1].Expression is not ObjectCreationExpressionSyntax creation ||
        creation.Type.ToString().Split('.').Last() != "DrawAnimationVertical" ||
        creation.ArgumentList?.Arguments.Count != 2) return;
    var draw = creation.ArgumentList.Arguments;
    if (Number(draw[1].Expression) is not int frames) return;
    if (draw[0].Expression.ToString() == "int.MaxValue" && frames == 3)
        itemBindings.Add(new { key, kind = "food" });
    else if (!food && Number(draw[0].Expression) is int ticksPerFrame)
        itemBindings.Add(new { key, kind = "animation", ticksPerFrame, frames, world });
}
var errors = new List<string>();
var requiredTextures = new List<ArtChecks.RequiredTexture>();
var build = Path.Combine(root, "build.txt");
var manifest = File.Exists(build) ? File.ReadAllText(build) : "";
var customAssets = Regex.IsMatch(manifest, @"(?im)^\s*(side\s*=\s*server|noCompile\s*=\s*true)\s*$");
var localization = new LocalizationChecks(mod, errors, warnings);
var textures = files.Where(f => Regex.IsMatch(f, @"\.(png|rawimg|xnb)$", RegexOptions.IgnoreCase))
    .Select(f => mod + "/" + f[..f.LastIndexOf('.')]).ToHashSet();

void Texture(string key, string at)
{
    if (key.EndsWith(".png", StringComparison.OrdinalIgnoreCase))
        warnings.Add($"{at} omit .png from texture key {key[..^4]}");
    else if (key.StartsWith(mod + "/", StringComparison.Ordinal) && !textures.Contains(key))
        warnings.Add($"{at} {(textures.Contains(key, StringComparer.OrdinalIgnoreCase) ? "texture case mismatch" : "missing texture")} {key}");
}

var sources = new List<(string Path, CompilationUnitSyntax Root)>();
var localTypes = new HashSet<string>();
foreach (var path in files)
{
    if (path.EndsWith(".hjson", StringComparison.OrdinalIgnoreCase))
    {
        localization.Read(path, File.ReadAllText(Path.Combine(root, path)));
        continue;
    }
    if (!path.EndsWith(".cs", StringComparison.OrdinalIgnoreCase)) continue;
    var tree = CSharpSyntaxTree.ParseText(File.ReadAllText(Path.Combine(root, path))).GetCompilationUnitRoot();
    localization.AddSource(tree.SyntaxTree);
    sources.Add((path, tree));
    localTypes.UnionWith(tree.DescendantNodes().OfType<BaseTypeDeclarationSyntax>().Select(t => t.Identifier.ValueText));
    localTypes.UnionWith(tree.DescendantNodes().OfType<UsingDirectiveSyntax>()
        .Where(u => u.Alias != null && u.GlobalKeyword.IsKind(SyntaxKind.GlobalKeyword))
        .Select(u => u.Alias.Name.Identifier.ValueText));
}

foreach (var (path, tree) in sources)
{
    string At(SyntaxNode node) => $"{path}:{node.GetLocation().GetLineSpan().StartLinePosition.Line + 1}";
    var imports = tree.DescendantNodes().OfType<UsingDirectiveSyntax>().ToArray();
    // A conditional override can change which texture the compiled class uses.
    var conditional = tree.ContainsDirectives && tree.DescendantTrivia().Any(t => t.IsKind(SyntaxKind.IfDirectiveTrivia));
    foreach (var cls in tree.DescendantNodes().OfType<ClassDeclarationSyntax>())
    {
        var baseName = cls.BaseList?.Types.FirstOrDefault()?.Type.ToString();
        var type = baseName?.Split('.').Last();
        var qualified = baseName == "Terraria.ModLoader." + type || baseName == "global::Terraria.ModLoader." + type;
        if (!qualified && (baseName != type || localTypes.Contains(type) ||
            imports.Any(u => u.Alias?.Name.Identifier.ValueText == type))) type = null;
        localization.Content(cls, type, At(cls));
        if (type == "Mod" && cls.Members.Any(m =>
            m is MethodDeclarationSyntax method && method.Identifier.ValueText == "CreateDefaultContentSource" ||
            m.DescendantTokens().Any(t => t.ValueText == "ContentAutoloadingEnabled")))
            customAssets = true;
        if (!customAssets && !conditional && (qualified || imports.Any(u => u.Alias == null && u.Name?.ToString() == "Terraria.ModLoader")))
            ArtChecks.RequireTextures(cls, type, mod, At(cls), requiredTextures);
        if (type != "ModItem")
        {
            ArtChecks.Drawing(cls, type, At(cls), warnings);
            continue;
        }
        var props = cls.Members.OfType<PropertyDeclarationSyntax>();
        var texture = props.FirstOrDefault(p => p.Identifier.ValueText == "Texture");
        var custom = cls.TypeParameterList != null ||
            cls.Modifiers.Any(SyntaxKind.AbstractKeyword) || cls.Modifiers.Any(SyntaxKind.PartialKeyword) ||
            cls.Parent is ClassDeclarationSyntax || props.Any(p => p.Identifier.ValueText == "Name") ||
            cls.Members.OfType<MethodDeclarationSyntax>().Any(m => m.Identifier.ValueText == "IsLoadingEnabled");
        var excluded = custom || cls.AttributeLists.Count > 0;
        if (texture != null)
        {
            if (texture.ExpressionBody?.Expression is LiteralExpressionSyntax literal)
            {
                Texture(literal.Token.ValueText, At(texture));
                if (!custom) ArtChecks.Equipment(cls, literal.Token.ValueText, mod, textures, At(cls), warnings);
                if (!excluded) ItemBinding(cls, literal.Token.ValueText);
            }
            continue;
        }
        if (custom) continue;
        var ns = string.Join("/", cls.Ancestors().OfType<BaseNamespaceDeclarationSyntax>()
            .Reverse().Select(n => n.Name.ToString().Replace('.', '/')));
        var key = ns + "/" + cls.Identifier.ValueText;
        ArtChecks.Equipment(cls, key, mod, textures, At(cls), warnings);
        if (excluded) continue;
        Texture(key, At(cls));
        ItemBinding(cls, key);
    }
    foreach (var call in tree.DescendantNodes().OfType<InvocationExpressionSyntax>())
    {
        if (call.Expression is not MemberAccessExpressionSyntax expr) continue;
        localization.Call(expr, call, At(call));
        if (expr.Name.Identifier.ValueText == "SetDefault" && expr.Expression.ToString() is "DisplayName" or "Tooltip")
            warnings.Add($"{At(call)} legacy SetDefault call");
        if (expr.Name.Identifier.ValueText == "Request" && expr.Expression.ToString().EndsWith("ModContent") &&
            call.ArgumentList.Arguments.FirstOrDefault()?.Expression is LiteralExpressionSyntax literal)
            Texture(literal.Token.ValueText, At(call));
    }
}
localization.Finish();
if (customAssets) requiredTextures.Clear();
Console.WriteLine(JsonSerializer.Serialize(new { warnings, errors, itemBindings, requiredTextures }));
