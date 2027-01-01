/**
 * Every class method, and every function in the logic files, says what it does in the same way:
 * Behavior, Exceptions, Returns, Parameters. This checks that they're all there and that they name
 * the real parameters, so the comments can't quietly fall behind the code.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, it, expect } from "vitest";

const filesIn = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? filesIn(join(dir, f.name)) : [join(dir, f.name)]));
// React screens (.tsx) are described in plain comments instead.
const FILES = ["app", "features", "lib", "party", "shared"].flatMap(filesIn).filter((f) => f.endsWith(".ts"));

type Described = { name: string; node: ts.Node; fn: ts.SignatureDeclaration };

function functionsIn(file: ts.SourceFile): Described[] {
  return file.statements.flatMap((s): Described[] => {
    if (ts.isFunctionDeclaration(s)) return [{ name: s.name!.text, node: s, fn: s }];
    if (ts.isVariableStatement(s))
      return s.declarationList.declarations.flatMap((d) => (d.initializer && ts.isArrowFunction(d.initializer) ? [{ name: d.name.getText(), node: s, fn: d.initializer }] : []));
    if (ts.isClassDeclaration(s))
      return s.members.flatMap((m) =>
        ts.isMethodDeclaration(m) || ts.isConstructorDeclaration(m) || ts.isAccessor(m)
          ? [{ name: `${s.name!.text}.${m.name?.getText() ?? "constructor"}`, node: m, fn: m }]
          : []
      );
    return [];
  });
}

const commentOn = (node: ts.Node) => ts.getJSDocCommentsAndTags(node).filter(ts.isJSDoc).at(-1)?.getText() ?? "";

describe.each(FILES)("comments in %s", (path) => {
  const file = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true);

  it("describe every function and method", () => {
    for (const { name, node, fn } of functionsIn(file)) {
      const comment = commentOn(node);
      for (const part of ["Behavior:", "Exceptions:", "Returns:", "Parameters:"]) expect(comment, `${name} needs "${part}"`).toContain(part);
      const described = [...comment.slice(comment.indexOf("Parameters:")).matchAll(/^ *\* {3}(\w+) - /gm)].map((m) => m[1]);
      expect(described, `${name}'s parameters`).toHaveLength(fn.parameters.length);
      // One that's taken apart, like { startsWith, exclude }, has no name of its own.
      fn.parameters.forEach((p, i) => ts.isIdentifier(p.name) && expect(described[i], name).toBe(p.name.text));
    }
  });

  it("describe every class", () => {
    for (const s of file.statements) if (ts.isClassDeclaration(s)) expect(commentOn(s), s.name!.text).not.toBe("");
  });
});
