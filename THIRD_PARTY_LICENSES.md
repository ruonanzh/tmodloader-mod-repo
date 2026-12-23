# Sources and licenses

- [tModManager](vendor/tmodmanager/README.md) supplies offline sprite rendering and XNB decoding under the [MIT license](vendor/tmodmanager/LICENSE).
- Internal AOTA revision 4d2fb22 supplies the editor, feedback contract, PNG codec, testing harness and writing checks. The five skills, tool guidance, Steam discovery, state updates and install transactions adapt its workflows and tests.
- Internal STS2 revision 6a9e411 informed the inspection tests and PNG link guidance.
- [C# Game Inspector](https://github.com/ruonanzh/csharp-game-inspector) supplies the inspection tools, the shared skill and the precompiled probe. See the [pinned revision](vendor/csharp-game-inspector/revision.json).
- The diagnostics helper loads Roslyn from Pi Desktop and Hjson from the installed tModLoader. Those libraries remain in their respective installations.
- MonoGame revision 16cfb481c331cefef07f686a9649ad04ad70de96 supplies the LZX decoder under [Ms-PL](tools/xnb-reader/LICENSE.txt). Retain the source notices.
- LabTick uses [HeadlessLink](tools/headless-test/LabTick/HeadlessLink.LICENSE) from csyyywy/terraria-dev-skills at 59c857c24845d6f3f01a265df5d230a0d7a5bd00 under MIT.
- The offline world reader and writer adapt TEdit/terraria-world-file-ts at c59e20816cadc960c664dfe711e25af5dff74410 under [MIT](vendor/terraria-world-file/LICENSE).
- The offline world viewer uses the palettes and tile renderer from TEdit/terraria-map-editor-web at 03331d4ba37fb6a873c35c28c646958e9c677615 under [MIT](vendor/tedit-web/LICENSE).
- TerraMod, ModCheck and the localization checks informed the test cases. Terraria and tModLoader files are not distributed.

## Inspection probe

The probe includes [ICSharpCode.Decompiler](https://github.com/icsharpcode/ILSpy) 11.1.0.9782. The following notice accompanies the [C# Game Inspector release](https://github.com/ruonanzh/csharp-game-inspector/blob/main/THIRD_PARTY_LICENSES.md).

```
MIT license

Copyright (c) 2011-2025 AlphaSierraPapa for the ILSpy team
Copyright (c) .NET Foundation and Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy of this
software and associated documentation files (the "Software"), to deal in the Software
without restriction, including without limitation the rights to use, copy, modify, merge,
publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons
to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or
substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED,
INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR
PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE
FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
DEALINGS IN THE SOFTWARE.
```
