using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using System.Text.RegularExpressions;

internal static class ArtChecks
{
    internal record RequiredTexture(string at, string kind, string key);

    // Registration and AutoStaticDefaults request textures before PreDraw runs.
    public static void RequireTextures(ClassDeclarationSyntax cls, string type, string mod, string at,
        List<RequiredTexture> required)
    {
        var kind = type switch {
            "ModNPC" => "NPC", "ModProjectile" => "projectile", "ModItem" => "item",
            "ModTile" => "tile", "ModWall" => "wall", "ModBuff" => "buff", _ => null
        };
        if (kind == null || cls.TypeParameterList != null || cls.ParameterList?.Parameters.Count > 0 ||
            cls.Modifiers.Any(SyntaxKind.AbstractKeyword) || cls.Modifiers.Any(SyntaxKind.PartialKeyword) ||
            cls.Parent is TypeDeclarationSyntax) return;
        var constructors = cls.Members.OfType<ConstructorDeclarationSyntax>()
            .Where(c => !c.Modifiers.Any(SyntaxKind.StaticKeyword)).ToArray();
        if (constructors.Length > 0 && constructors.All(c => c.ParameterList.Parameters.Count > 0)) return;
        var attributes = cls.AttributeLists.SelectMany(a => a.Attributes)
            .Select(a => a.Name.GetLastToken().ValueText).ToHashSet();
        if (attributes.Overlaps(new[] { "Autoload", "AutoloadAttribute", "ExtendsFromMod", "ExtendsFromModAttribute" })) return;
        bool Method(string name) => cls.Members.OfType<MethodDeclarationSyntax>()
            .Any(m => m.Identifier.ValueText == name);
        if (Method("IsLoadingEnabled")) return;

        // An unresolved override must never fall back to the default path.
        string Property(string name, string fallback)
        {
            var p = cls.Members.OfType<PropertyDeclarationSyntax>()
                .FirstOrDefault(p => p.Identifier.ValueText == name && p.Modifiers.Any(SyntaxKind.OverrideKeyword));
            if (p == null) return fallback;
            var getter = p.AccessorList?.Accessors.FirstOrDefault(a => a.IsKind(SyntaxKind.GetAccessorDeclaration));
            var value = p.ExpressionBody?.Expression ?? getter?.ExpressionBody?.Expression;
            if (getter?.Body?.Statements is [ReturnStatementSyntax statement]) value = statement.Expression;
            if (value is IdentifierNameSyntax id)
                value = cls.Members.OfType<FieldDeclarationSyntax>()
                    .Where(f => f.Modifiers.Any(SyntaxKind.ConstKeyword))
                    .SelectMany(f => f.Declaration.Variables)
                    .FirstOrDefault(v => v.Identifier.ValueText == id.Identifier.ValueText)?.Initializer?.Value;
            return (value as LiteralExpressionSyntax)?.Token.Value as string;
        }

        void Add(string label, string key)
        {
            if (key != null && key.StartsWith(mod + "/", StringComparison.Ordinal))
                required.Add(new(at, label, key));
        }

        var name = Property("Name", cls.Identifier.ValueText);
        var ns = string.Join(".", cls.Ancestors().OfType<BaseNamespaceDeclarationSyntax>()
            .Reverse().Select(n => n.Name.ToString()));
        var texture = Property("Texture", name == null ? null : (ns + "." + name).Replace('.', '/'));
        if (!Method("AutoStaticDefaults") || type is "ModTile" or "ModWall" or "ModBuff")
            Add(kind, texture);
        if (type != "ModNPC") return;
        if (attributes.Contains("AutoloadHead"))
            Add("NPC head", Property("HeadTexture", texture + "_Head"));
        if (attributes.Contains("AutoloadBossHead"))
            Add("boss head", Property("BossHeadTexture", texture + "_Head_Boss"));
    }

    public static void Equipment(ClassDeclarationSyntax cls, string key, string mod,
        HashSet<string> textures, string at, List<string> warnings)
    {
        if (!key.StartsWith(mod + "/", StringComparison.Ordinal) || cls.AttributeLists.Count == 0) return;
        var attributes = cls.AttributeLists.SelectMany(list => list.Attributes).ToArray();
        if (attributes.Any(a => a.Name.ToString().Split('.').Last() is not ("AutoloadEquip" or "AutoloadEquipAttribute"))) return;
        var missing = attributes.Where(a => a.ArgumentList != null)
            .SelectMany(a => a.ArgumentList.Arguments)
            .Select(a => a.Expression).OfType<MemberAccessExpressionSyntax>()
            .Where(m => m.Expression.ToString().Split('.').Last() == "EquipType")
            .Select(m => key + "_" + m.Name.Identifier.ValueText)
            .Where(path => !textures.Contains(path)).Distinct().Select(path => path + ".png").ToArray();
        if (missing.Length > 0)
            warnings.Add($"{at} {cls.Identifier} missing expected worn texture: {string.Join(", ", missing)}");
    }

    public static void Drawing(ClassDeclarationSyntax cls, string type, string at, List<string> warnings)
    {
        if (type is not ("ModMount" or "ModNPC" or "ModProjectile" or "ModTile") ||
            cls.TypeParameterList != null || cls.Modifiers.Any(SyntaxKind.AbstractKeyword) ||
            cls.Modifiers.Any(SyntaxKind.PartialKeyword)) return;
        var methods = cls.Members.OfType<MethodDeclarationSyntax>().ToArray();
        if (methods.Any(m => m.Identifier.ValueText is "PreDraw" or "Draw" or "IsLoadingEnabled")) return;

        var nodes = methods.SelectMany(m => m.DescendantNodes()).ToArray();
        var writes = nodes.OfType<AssignmentExpressionSyntax>().ToArray();
        var calls = nodes.OfType<InvocationExpressionSyntax>().ToArray();
        var name = cls.Identifier.ValueText;
        // An index can be Type, a content lookup or an alias. Do not guess its value.
        bool Registered(string field) => writes.Any(w => w.Left is ElementAccessExpressionSyntax index &&
            index.Expression.ToString().Split('.').Last() == field &&
            !(field == "tileFrameImportant" && index.ArgumentList.Arguments.ToString() == "Type" &&
              w.IsKind(SyntaxKind.SimpleAssignmentExpression) && w.Right.IsKind(SyntaxKind.FalseLiteralExpression)));

        if (type == "ModMount")
        {
            var fields = writes.ToLookup(w => w.Left.ToString().Replace("this.MountData.", "MountData."));
            if (!fields.Any(f => f.Key.StartsWith("MountData.")) ||
                nodes.OfType<ArgumentSyntax>().Any(a => a.Expression.ToString() == "MountData") ||
                nodes.OfType<EqualsValueClauseSyntax>().Any(v => v.Value.ToString() == "MountData")) return;
            var missing = new[] { "textureWidth", "textureHeight", "totalFrames", "playerYOffsets" }
                .Select(f => "MountData." + f)
                .Where(f => !fields.Contains(f) ||
                    (f is "MountData.textureWidth" or "MountData.textureHeight" &&
                     fields[f].All(w => w.IsKind(SyntaxKind.SimpleAssignmentExpression) &&
                         w.Right is LiteralExpressionSyntax literal && literal.Token.Value is 0))).ToArray();
            if (missing.Length > 0)
                warnings.Add($"{at} {name} may have incomplete drawing settings. Check {string.Join(", ", missing)}.");
            return;
        }

        if (type == "ModTile")
        {
            if (Registered("tileFrameImportant") || !calls.Any(c => c.Expression.ToString() == "TileObjectData.addTile" &&
                c.ArgumentList.Arguments.FirstOrDefault()?.Expression.ToString() == "Type")) return;
            var sizes = writes.Where(w => w.Left.ToString() is "TileObjectData.newTile.Width" or "TileObjectData.newTile.Height").ToArray();
            var multi = sizes.Any(w => w.Right is LiteralExpressionSyntax l && l.Token.Value is int n && n > 1);
            if (sizes.Length == 0)
                multi = calls.Any(c => c.Expression.ToString() == "TileObjectData.newTile.CopyFrom" &&
                    Regex.IsMatch(c.ArgumentList.Arguments.FirstOrDefault()?.Expression.ToString() ?? "",
                        @"^TileObjectData\.Style(?:[2-9]x[1-9]|1x[2-9])"));
            if (multi)
                warnings.Add($"{at} {name} registers multi-tile placement data. Check Main.tileFrameImportant[Type] to preserve its frames.");
            return;
        }

        var npc = type == "ModNPC";
        var field = npc ? "npcFrameCount" : "projFrames";
        var frame = npc ? "NPC.frame.Y" : "Projectile.frame";
        if (Registered(field)) return;
        bool Advances(AssignmentExpressionSyntax w) => w.Left.ToString() == frame &&
            (w.IsKind(SyntaxKind.AddAssignmentExpression) || w.IsKind(SyntaxKind.SubtractAssignmentExpression) ||
             w.Right is LiteralExpressionSyntax l && l.Token.Value is int n && n > 0 ||
             w.Right.IsKind(SyntaxKind.MultiplyExpression) || w.Right.IsKind(SyntaxKind.ModuloExpression));
        if (writes.Any(Advances) ||
            nodes.OfType<PostfixUnaryExpressionSyntax>().Any(p => p.Operand.ToString() == frame && p.IsKind(SyntaxKind.PostIncrementExpression)) ||
            nodes.OfType<PrefixUnaryExpressionSyntax>().Any(p => p.Operand.ToString() == frame && p.IsKind(SyntaxKind.PreIncrementExpression)))
            warnings.Add($"{at} {name} changes animation frames. Check Main.{field}[Type] for this {(npc ? "NPC" : "projectile")}.");
    }
}
