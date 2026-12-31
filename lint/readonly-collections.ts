// 書きかえない Array, Map, Set に、ReadonlyArray, ReadonlyMap, ReadonlySet を使わせる ESLint のルール。
// 引数・変数・プロパティ・戻り値に書いた型と、型を書いていない new Map() や new Set()、ファイルのいちばん外側の配列のうち、
// プロジェクトのどこからも中身を書きかえていないものを知らせる。書きかえるか、書きかえられる型のところへ渡していれば、知らせない。
// 型の中の型 (Foo[][] の内側など) と、関数の中の型を書いていない配列は見ない。.astro の中のコードも見られない
import type { Rule } from "eslint";
import ts from "typescript";

const MUTATORS: Readonly<Record<string, ReadonlySet<string>>> = {
  Array: new Set(["push", "pop", "shift", "unshift", "splice", "sort", "reverse", "fill", "copyWithin"]),
  Map: new Set(["set", "delete", "clear"]),
  Set: new Set(["add", "delete", "clear"]),
};

/** 型を書けるもの。書いていないときは、その場所を指す */
type Declaration = ts.ParameterDeclaration | ts.VariableDeclaration | ts.PropertyDeclaration | ts.PropertySignature | ts.SignatureDeclaration;

const isDeclaration = (node: ts.Node): node is Declaration =>
  ts.isParameter(node) || ts.isVariableDeclaration(node) || ts.isPropertyDeclaration(node) || ts.isPropertySignature(node) || ts.isFunctionLike(node);

/** 書きかえられる Array, Map, Set なら、その名前。ほかの型との和なら、どれか 1 つでもそうなら返す */
const mutableName = (type: ts.Type): string | undefined => {
  if (type.isUnion()) return type.types.map(mutableName).find((name) => name !== undefined);
  const name = type.symbol?.name;
  return name !== undefined && Object.hasOwn(MUTATORS, name) ? name : undefined;
};

/** 代入される側か。[a[0], a[1]] = [1, 2] のような分割代入も含む */
const isAssigned = (node: ts.Node): boolean => {
  const { parent } = node;
  if (ts.isBinaryExpression(parent)) {
    const kind = parent.operatorToken.kind;
    return parent.left === node && kind >= ts.SyntaxKind.FirstAssignment && kind <= ts.SyntaxKind.LastAssignment;
  }
  if (ts.isPrefixUnaryExpression(parent) || ts.isPostfixUnaryExpression(parent)) return parent.operator === ts.SyntaxKind.PlusPlusToken || parent.operator === ts.SyntaxKind.MinusMinusToken;
  if (ts.isDeleteExpression(parent)) return true;
  if (ts.isForOfStatement(parent) || ts.isForInStatement(parent)) return parent.initializer === node;
  return (ts.isArrayLiteralExpression(parent) || ts.isParenthesizedExpression(parent) || ts.isNonNullExpression(parent)) && isAssigned(parent);
};

/** プロジェクトの中で、中身を書きかえているか、書きかえられる型として渡しているもの */
const findMutated = (program: ts.Program): ReadonlySet<ts.Node> => {
  const checker = program.getTypeChecker();
  const mutated = new Set<ts.Node>();

  /** Score["tunes"] のように書いた型の、もとのプロパティ */
  const markIndexed = ({ objectType, indexType }: ts.IndexedAccessTypeNode): void => {
    if (ts.isLiteralTypeNode(indexType) && ts.isStringLiteral(indexType.literal)) markSymbol(checker.getTypeFromTypeNode(objectType).getProperty(indexType.literal.text));
  };
  const markSymbol = (symbol: ts.Symbol | undefined): void => {
    const target = symbol && symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
    for (const node of target?.declarations ?? []) {
      if (mutated.has(node)) continue;
      mutated.add(node);
      // Score["tunes"] のように書いた型は、そのプロパティの型と同じもの
      if (isDeclaration(node) && node.type && ts.isIndexedAccessTypeNode(node.type)) markIndexed(node.type);
      // 型を書いていない変数は、もとの値と同じもの
      if (ts.isVariableDeclaration(node) && !node.type && node.initializer) mark(node.initializer);
      else if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
        const name = node.propertyName ?? node.name;
        if (ts.isIdentifier(name)) markSymbol(checker.getTypeAtLocation(node.parent).getProperty(name.text));
      }
    }
  };
  /** この式の値を書きかえる */
  const mark = (node: ts.Expression): void => {
    if (ts.isIdentifier(node)) markSymbol(checker.getSymbolAtLocation(node));
    else if (ts.isPropertyAccessExpression(node)) markSymbol(checker.getSymbolAtLocation(node.name));
    else if (ts.isParenthesizedExpression(node) || ts.isNonNullExpression(node) || ts.isAwaitExpression(node) || ts.isSatisfiesExpression(node)) mark(node.expression);
    else if (ts.isCallExpression(node)) {
      const declaration = checker.getResolvedSignature(node)?.declaration;
      if (declaration) mutated.add(declaration);
    } else if (ts.isConditionalExpression(node)) {
      mark(node.whenTrue);
      mark(node.whenFalse);
    } else if (ts.isBinaryExpression(node)) {
      mark(node.left);
      mark(node.right);
    }
  };
  const visit = (node: ts.Node): void => {
    if (ts.isPropertyAccessExpression(node)) {
      const name = mutableName(checker.getTypeAtLocation(node.expression));
      if (name !== undefined && (MUTATORS[name]!.has(node.name.text) || isAssigned(node))) mark(node.expression);
    } else if (ts.isElementAccessExpression(node) && isAssigned(node)) mark(node.expression);
    // 省略した書き方 { list } は、変数の list を渡している
    if (ts.isShorthandPropertyAssignment(node)) {
      const type = checker.getContextualType(node.name);
      if (type && mutableName(type)) markSymbol(checker.getShorthandAssignmentValueSymbol(node));
    } else if (ts.isExpression(node) && (ts.isIdentifier(node) || ts.isPropertyAccessExpression(node) || ts.isCallExpression(node))) {
      const type = checker.getContextualType(node);
      if (type && (mutableName(type) !== undefined || type.flags & ts.TypeFlags.Any)) mark(node);
    }
    ts.forEachChild(node, visit);
  };
  for (const file of program.getSourceFiles()) if (!file.isDeclarationFile && !file.fileName.includes("/node_modules/")) visit(file);
  return mutated;
};

const cache = new WeakMap<ts.Program, ReadonlySet<ts.Node>>();
const mutatedIn = (program: ts.Program): ReadonlySet<ts.Node> => {
  const known = cache.get(program);
  if (known) return known;
  const mutated = findMutated(program);
  cache.set(program, mutated);
  return mutated;
};

/** 書いてある型のうち、書きかえられる Array, Map, Set。undefined などとの和なら、その中から探す */
const mutableTypesIn = (type: ts.TypeNode): ReadonlyArray<ts.ArrayTypeNode | ts.TypeReferenceNode> => {
  if (ts.isUnionTypeNode(type)) return type.types.flatMap(mutableTypesIn);
  if (ts.isParenthesizedTypeNode(type)) return mutableTypesIn(type.type);
  if (ts.isArrayTypeNode(type)) return [type];
  return ts.isTypeReferenceNode(type) && ts.isIdentifier(type.typeName) && Object.hasOwn(MUTATORS, type.typeName.text) ? [type] : [];
};

const isTopLevelArray = (node: ts.VariableDeclaration | ts.PropertyDeclaration): boolean =>
  ts.isVariableDeclaration(node) && ts.isVariableStatement(node.parent.parent) && ts.isSourceFile(node.parent.parent.parent) && node.initializer !== undefined && ts.isArrayLiteralExpression(node.initializer) &&
  node.initializer.elements.length > 0;

export const readonlyCollections: Rule.RuleModule = {
  meta: {
    type: "suggestion",
    fixable: "code",
    schema: [],
    docs: { description: "書きかえない Array, Map, Set を、読み取り専用の型にする" },
    messages: {
      written: "中身を書きかえていないので、Readonly{{name}} にしてください。",
      inferred: "中身を書きかえていないので、変数に Readonly{{name}} の型を書いてください。",
    },
  },
  create(context) {
    const program: ts.Program | undefined = context.sourceCode.parserServices.program;
    const file = program?.getSourceFile(context.filename);
    if (!program || !file) return {};
    const mutated = mutatedIn(program);
    const checker = program.getTypeChecker();

    const report = (node: ts.Node, messageId: "written" | "inferred", name: string, fix?: Rule.ReportFixer) => {
      const [start, end] = [node.getStart(file), node.getEnd()].map((at) => context.sourceCode.getLocFromIndex(at));
      context.report({ loc: { start: start!, end: end! }, messageId, data: { name }, fix: fix ?? null });
    };
    const check = (node: Declaration) => {
      if (mutated.has(node)) return;
      if (node.type) {
        const functionNode = ts.isParameter(node) ? node.parent : ts.isFunctionLike(node) ? node : undefined;
        // 関数の型だけでは、引数や戻り値をどう使うかが分からない。引数として渡す関数の戻り値も、受け取る側しだい
        if (functionNode && !("body" in functionNode && functionNode.body)) return;
        if (ts.isFunctionLike(node) && ts.isCallExpression(node.parent)) return;
        for (const type of mutableTypesIn(node.type)) {
          const range: [number, number] = [type.getStart(file), type.getEnd()];
          if (ts.isArrayTypeNode(type)) {
            const element = ts.isParenthesizedTypeNode(type.elementType) ? type.elementType.type : type.elementType;
            report(type, "written", "Array", (fixer) => fixer.replaceTextRange(range, `ReadonlyArray<${element.getText(file)}>`));
          } else report(type, "written", type.typeName.getText(file), (fixer) => fixer.insertTextBeforeRange(range, "Readonly"));
        }
      } else if ((ts.isVariableDeclaration(node) || ts.isPropertyDeclaration(node)) && ts.isIdentifier(node.name) && node.initializer) {
        if (!ts.isNewExpression(node.initializer) && !isTopLevelArray(node)) return;
        const name = mutableName(checker.getTypeAtLocation(node));
        if (name !== undefined) report(node.name, "inferred", name);
      }
    };
    const visit = (node: ts.Node): void => {
      if (isDeclaration(node)) check(node);
      ts.forEachChild(node, visit);
    };
    return { Program: () => visit(file) };
  },
};
