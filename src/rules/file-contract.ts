import { defineRule, type ESTree } from "@oxlint/plugins";
import {
  type DeclarationKind,
  type Locale,
  LOCALE_SCHEMA,
  type Messages,
  messagesFor,
  resolveLocale,
} from "../messages.ts";
import {
  calleeText,
  descendants,
  isFunction,
  type Node,
} from "../utils/ast.ts";
import {
  biomeCognitiveComplexities,
  COGNITIVE_LIMIT_SCHEMA,
  type CognitiveLimit,
  type CognitiveLimitOptions,
  type CognitiveVariant,
  cognitiveComplexity,
  normalizeCognitiveLimit,
} from "../utils/cognitive-complexity.ts";
import {
  COMPLEXITY_LIMIT_SCHEMA,
  type ComplexityLimit,
  cyclomaticComplexity,
  normalizeComplexityLimit,
} from "../utils/complexity.ts";
import {
  collectRenderUsages,
  createDeclarationMatcher,
  type DeclarationOption,
  type RenderUsages,
} from "../utils/declaration-entries.ts";
import {
  type ExpandedExports,
  type ExportContractEntry,
  type ExportGroups,
  expandExports,
  resolveExportGroups,
} from "../utils/export-groups.ts";
import {
  checkSignature,
  type SignatureEntry,
} from "../utils/export-signature.ts";
import { globToRegExp } from "../utils/glob.ts";
import { createHookReturnResolver } from "../utils/hook-return.ts";
import {
  type ExpandedImports,
  expandImports,
  type ImportEntry,
  type ImportGroups,
  resolveImportGroups,
} from "../utils/import-groups.ts";
import {
  countedLines,
  fileLineRange,
  LINE_LIMIT_SCHEMA,
  type LineLimit,
  type LineLimitOptions,
  normalizeLineLimit,
  type SourceLines,
  sourceLinesOf,
} from "../utils/line-count.ts";
import {
  collectLocalTypes,
  functionName,
  type LocalTypes,
  paramPropertyCounts,
  returnPropertyCounts,
} from "../utils/object-size.ts";
import { optionsParamViolations } from "../utils/options-param.ts";
import {
  createPropMembersResolver,
  type PropertyOwner,
  type PropMember,
  type PropMembers,
} from "../utils/prop-members.ts";
import {
  type FunctionHookResolver,
  returnedFunctions,
} from "../utils/returned-functions.ts";
import {
  applyRole,
  type Inherited,
  inheritedOf,
  resolveRoles,
} from "../utils/roles.ts";
import {
  collectImportedTypes,
  type FunctionNode,
  type ImportedType,
  paramsNotDerivedFrom,
  type TypeScope,
} from "../utils/type-origin.ts";
import {
  normalizeTypeText,
  typePatternToRegExp,
} from "../utils/type-pattern.ts";

export type ParamTypeEntry = { from: string; names?: string[] };

export type OptionsParamEntry = { maxProperties: number };

export type PropValuesEntry = {
  arrays?: boolean;
  /** Type patterns that props whose names match the key glob may also take, such as `{ "masked*": ["FragmentOf<typeof *>"] }`. */
  named?: Record<string, string[]>;
  slots?: string[];
  types?: string[];
  /** Imports, like `params`, whose types (and types derived from them) count as primitives. */
  typesFrom?: ParamTypeEntry[];
  /** `"report"` reports a props type, or a part of it, that cannot be followed, such as a type from node_modules. */
  unresolved?: "ignore" | "report";
};

export type ExportEntry = SignatureEntry & {
  /** The highest cognitive complexity the function may have. */
  cognitiveComplexity?: CognitiveLimit;
  /** The highest cyclomatic complexity the function may have. */
  complexity?: ComplexityLimit;
  definition?: string;
  kind: DeclarationKind;
  /** The most lines the function may have. */
  maxLinesPerFunction?: LineLimit;
  /** The most properties one object parameter of the function may have. */
  maxParamProperties?: number;
  /** The most properties an object the function returns may have. */
  maxReturnProperties?: number;
  name?: string;
  optionsParam?: OptionsParamEntry;
  params?: ParamTypeEntry[];
  propFunctions?: string[];
  propValues?: PropValuesEntry;
  returnFunctions?: string[];
};

export type FileContractOptions = {
  declarations?: DeclarationOption[];
  defaultExport?: boolean;
  exports?: ExportContractEntry[];
  /**
   * The name of a shared contract in `settings["file-contract"].roles`.
   * Its imports, exports, declarations and side effects come before this rule's own, and its other keys apply unless this rule sets them.
   */
  extends?: string;
  imports?: ImportEntry[];
  /** The highest cognitive complexity each function in the file may have, nested ones included. */
  cognitiveComplexity?: CognitiveLimit;
  locale?: Locale;
  /** The most lines the file may have. */
  maxLines?: LineLimit;
  /** The most lines each function in the file may have, nested ones included. */
  maxLinesPerFunction?: LineLimit;
  role: string;
  sideEffects?: string[];
};

type Report = (
  node: Node,
  message: string,
  range?: PropMember["range"],
) => void;

type TextOf = (node: Node) => string;

const DECLARATION_KIND_SCHEMA = {
  enum: ["constant", "errorClass", "function", "type"],
  type: "string",
} as const;

const PATTERNS_SCHEMA = {
  items: { type: "string" },
  type: "array",
} as const;

const DECLARATION_SCHEMA = {
  anyOf: [
    DECLARATION_KIND_SCHEMA,
    {
      additionalProperties: false,
      properties: {
        annotation: PATTERNS_SCHEMA,
        kind: DECLARATION_KIND_SCHEMA,
        name: { type: "string" },
        renderedIn: PATTERNS_SCHEMA,
      },
      required: ["kind"],
      type: "object",
    },
  ],
} as const;

const PARAM_TYPES_SCHEMA = {
  items: {
    additionalProperties: false,
    properties: {
      from: { type: "string" },
      names: PATTERNS_SCHEMA,
    },
    required: ["from"],
    type: "object",
  },
  type: "array",
} as const;

const isFunctionNode = (node: Node | null | undefined): node is FunctionNode =>
  node?.type === "ArrowFunctionExpression" ||
  node?.type === "FunctionExpression";

const kindOfVariable = (
  declarator: ESTree.VariableDeclarator,
): DeclarationKind =>
  isFunctionNode(declarator.init) ? "function" : "constant";

/** A class that extends `Error`, or a class whose name ends in `Error`, such as `TypeError`. */
const isErrorClass = (node: ESTree.Class): boolean =>
  node.superClass?.type === "Identifier" &&
  node.superClass.name.endsWith("Error");

type Declared = {
  declarator?: ESTree.VariableDeclarator;
  definition?: Node;
  fn?: FunctionNode;
  kind: DeclarationKind;
  name: string;
  node: Node;
};

const declaredOf = (node: Node): Declared[] | null => {
  switch (node.type) {
    case "TSTypeAliasDeclaration":
      return [
        {
          definition: node.typeAnnotation,
          kind: "type",
          name: node.id.name,
          node,
        },
      ];
    case "TSInterfaceDeclaration":
      return [{ kind: "type", name: node.id.name, node }];
    case "FunctionDeclaration":
      return node.id
        ? [{ fn: node, kind: "function", name: node.id.name, node }]
        : null;
    case "ClassDeclaration":
      return node.id && isErrorClass(node)
        ? [{ kind: "errorClass", name: node.id.name, node }]
        : null;
    case "VariableDeclaration":
      if (node.kind !== "const") return null;
      return node.declarations.map((declarator) => ({
        declarator,
        fn: isFunctionNode(declarator.init) ? declarator.init : undefined,
        kind: kindOfVariable(declarator),
        name: declarator.id.type === "Identifier" ? declarator.id.name : "",
        node: declarator,
      }));
    default:
      return null;
  }
};

const moduleExportName = (name: ESTree.ModuleExportName): string =>
  name.type === "Identifier" ? name.name : String(name.value);

const importedValueName = (
  specifier: ESTree.ImportDeclarationSpecifier,
): string | null => {
  if (specifier.type === "ImportDefaultSpecifier") return "default";
  if (specifier.type === "ImportNamespaceSpecifier") return "*";
  if (specifier.importKind === "type") return null;
  return moduleExportName(specifier.imported);
};

const valueImportNames = (node: ESTree.ImportDeclaration): string[] | null => {
  if (node.importKind === "type") return null;
  const names = node.specifiers.flatMap((specifier) => {
    const name = importedValueName(specifier);
    return name === null ? [] : [name];
  });
  return node.specifiers.length > 0 && names.length === 0 ? null : names;
};

const reexportedValueNames = (
  node: ESTree.ExportNamedDeclaration,
): string[] | null => {
  if (node.exportKind === "type") return null;
  const names = node.specifiers
    .filter((specifier) => specifier.exportKind !== "type")
    .map((specifier) => moduleExportName(specifier.local));
  return node.specifiers.length > 0 && names.length === 0 ? null : names;
};

const exportedName = (specifier: ESTree.ExportSpecifier): string =>
  moduleExportName(specifier.exported);

const localName = (specifier: ESTree.ExportSpecifier): string =>
  moduleExportName(specifier.local);

const listOrNone = (messages: Messages, items: string[]) =>
  items.length > 0 ? items.join(", ") : messages.none;

const describeContract = (
  options: FileContractOptions,
  { exports, imports }: { exports: ExpandedExports; imports: ExpandedImports },
  messages: Messages,
  inherited: Inherited | undefined,
) => {
  const markInherited =
    (count: number) =>
    (text: string, index: number): string =>
      inherited && index < count
        ? messages.inheritedEntry(text, inherited.role)
        : text;
  const declarations = options.declarations ?? [];
  const declarationLabels = [
    ...new Set(
      declarations.map(
        (option) =>
          messages.kind[typeof option === "string" ? option : option.kind],
      ),
    ),
  ];
  return {
    allowedDeclarations: listOrNone(
      messages,
      declarations.map(messages.describeDeclaration),
    ),
    allowedExports: listOrNone(
      messages,
      exports.descriptions
        .map(messages.describeExport)
        .map(markInherited(inherited?.exports ?? 0)),
    ),
    allowedImports: listOrNone(
      messages,
      imports.descriptions
        .map(messages.describeImport)
        .map(markInherited(inherited?.imports ?? 0)),
    ),
    allowedStatements: listOrNone(messages, [
      "import",
      "export",
      ...(options.defaultExport ? [messages.defaultExportStatement] : []),
      ...declarationLabels,
      ...(options.sideEffects ?? []).map((callee) => `${callee}()`),
    ]),
  };
};

const matchesDefinition = (
  pattern: RegExp | null,
  definitionText: string | undefined,
) =>
  pattern === null ||
  (definitionText !== undefined &&
    pattern.test(normalizeTypeText(definitionText)));

type ExportTarget = Pick<
  Declared,
  "declarator" | "definition" | "fn" | "kind" | "name" | "node"
> & { localName?: string };

const paramTypeMatcher = (entries: ParamTypeEntry[]) => {
  const patterns = entries.map(({ from, names }) => ({
    from: globToRegExp(from),
    names: names?.map(globToRegExp) ?? null,
  }));
  return ({ name, source }: ImportedType) =>
    patterns.some(
      (pattern) =>
        pattern.from.test(source) &&
        (pattern.names === null ||
          pattern.names.some((namePattern) => namePattern.test(name))),
    );
};

const optionsParamLimit = (entries: ExportEntry[]) => {
  const limits = entries.map((entry) => entry.optionsParam?.maxProperties);
  return limits.every((limit) => limit !== undefined)
    ? Math.min(...limits)
    : null;
};

const optionsParamIndex = (
  fn: FunctionNode,
  maxOptionProperties: number | null,
) =>
  maxOptionProperties !== null && fn.params.length > 1
    ? fn.params.length - 1
    : null;

const createOptionsParamChecker =
  (options: FileContractOptions, report: Report) =>
  (
    name: string,
    { index, param }: { index: number; param: Node },
    scope: TypeScope,
    maxOptionProperties: number,
  ) => {
    for (const violation of optionsParamViolations(
      param,
      scope,
      maxOptionProperties,
    )) {
      report(
        violation.node,
        messagesFor(options.locale).optionsParam(
          options.role,
          name,
          index + 1,
          violation,
          maxOptionProperties,
        ),
      );
    }
  };

const createParamChecker = (options: FileContractOptions, report: Report) => {
  const checkOptionsParam = createOptionsParamChecker(options, report);
  return (
    { fn, name }: ExportTarget,
    entries: ParamTypeEntry[],
    scope: TypeScope,
    maxOptionProperties: number | null,
  ) => {
    if (!fn) return;
    const messages = messagesFor(options.locale);
    const allowedTypes = entries.map(messages.describeParamType).join(", ");
    const optionsIndex = optionsParamIndex(fn, maxOptionProperties);
    const matcher = paramTypeMatcher(entries);
    for (const violation of paramsNotDerivedFrom(fn, scope, matcher)) {
      if (violation.index === optionsIndex && maxOptionProperties !== null) {
        checkOptionsParam(name, violation, scope, maxOptionProperties);
        continue;
      }
      report(
        violation.param,
        messages.paramNotDerived(
          options.role,
          name,
          violation.index + 1,
          allowedTypes,
          maxOptionProperties,
        ),
      );
    }
  };
};

const functionNamePatterns = (
  entries: ExportEntry[],
  key: "propFunctions" | "returnFunctions",
) =>
  entries.some((entry) => entry[key] === undefined)
    ? null
    : entries.flatMap((entry) => entry[key] ?? []);

const createReturnFunctionChecker =
  (options: FileContractOptions, report: Report) =>
  (
    { fn, name }: ExportTarget,
    patterns: string[],
    fileFunctionNames: ReadonlySet<string>,
    isFunctionHook: FunctionHookResolver,
  ) => {
    if (!fn) return;
    const matchers = patterns.map(globToRegExp);
    for (const returned of returnedFunctions(
      fn,
      fileFunctionNames,
      isFunctionHook,
    )) {
      if (matchers.some((matcher) => matcher.test(returned.name))) continue;
      report(
        returned.node,
        messagesFor(options.locale).returnFunctionName(
          options.role,
          name,
          returned.name,
          patterns,
        ),
      );
    }
  };

const propValuesOf = (entries: ExportEntry[]) =>
  entries.some((entry) => entry.propValues === undefined)
    ? null
    : {
        arrays: entries.some((entry) => entry.propValues?.arrays === true),
        named: entries.flatMap((entry) =>
          Object.entries(entry.propValues?.named ?? {}).map(
            ([pattern, types]) => ({ pattern, types }),
          ),
        ),
        slots: entries.flatMap((entry) => entry.propValues?.slots ?? []),
        types: entries.flatMap((entry) => entry.propValues?.types ?? []),
        typesFrom: entries.flatMap(
          (entry) => entry.propValues?.typesFrom ?? [],
        ),
        unresolved: entries.every(
          (entry) => entry.propValues?.unresolved === "report",
        ),
      };

type PropValues = NonNullable<ReturnType<typeof propValuesOf>>;

type NamedPropValues = PropValues["named"][number];

type PropContract = {
  functionPatterns: string[] | null;
  values: PropValues | null;
};

const propertyOwnerOf = (target: ExportTarget): PropertyOwner => ({
  kind: target.kind === "type" ? "type" : "component",
  name: target.localName ?? target.name,
});

const createPropChecker = (options: FileContractOptions, report: Report) => {
  const messages = messagesFor(options.locale);

  const checkFunctionName = (
    target: ExportTarget,
    prop: PropMember,
    patterns: string[],
  ) => {
    if (!prop.isFunction) return;
    if (patterns.some((pattern) => globToRegExp(pattern).test(prop.name))) {
      return;
    }
    report(
      target.node,
      messages.propFunctionName(options.role, target, prop, patterns),
      prop.range,
    );
  };

  const checkValue = (
    target: ExportTarget,
    prop: PropMember,
    values: PropValues,
  ) => {
    const isSlot =
      prop.isSlotType &&
      values.slots.some((pattern) => globToRegExp(pattern).test(prop.name));
    if (isSlot) return;
    const matches = ({ pattern }: NamedPropValues) =>
      globToRegExp(pattern).test(prop.name);
    const types = [
      ...values.types,
      ...values.named.filter(matches).flatMap((named) => named.types),
    ];
    const importedTypes =
      values.typesFrom.length > 0 ? paramTypeMatcher(values.typesFrom) : null;
    if (prop.isAllowedValue({ arrays: values.arrays, importedTypes, types })) {
      return;
    }
    report(
      target.node,
      messages.propValue(options.role, target, prop, {
        ...values,
        named: values.named.filter((named) => !matches(named)),
        types,
      }),
      prop.range,
    );
  };

  const checkProp = (
    target: ExportTarget,
    prop: PropMember,
    { functionPatterns, values }: PropContract,
  ) => {
    if (functionPatterns !== null) {
      checkFunctionName(target, prop, functionPatterns);
    }
    if (values !== null) checkValue(target, prop, values);
  };

  return (
    target: ExportTarget,
    contract: PropContract,
    propMembersOf: PropMembersResolver,
  ) => {
    if (contract.functionPatterns === null && contract.values === null) return;
    const { props, unresolved } = propMembersOf(propertyOwnerOf(target));
    for (const prop of props) {
      checkProp(target, prop, contract);
    }
    if (!contract.values?.unresolved) return;
    for (const propsType of unresolved) {
      report(
        target.node,
        messages.propsTypeUnresolved(options.role, target, propsType),
        propsType.range,
      );
    }
  };
};

type SizeKey = "maxParamProperties" | "maxReturnProperties";

/** The loosest cognitive complexity limit of the matched entries, or null when any of them leaves it open. */
const cognitiveLimit = (entries: ExportEntry[]) => {
  const limits = entries.map((entry) =>
    entry.cognitiveComplexity === undefined
      ? undefined
      : normalizeCognitiveLimit(entry.cognitiveComplexity),
  );
  if (limits.some((limit) => limit === undefined)) return null;
  return (limits as CognitiveLimitOptions[]).reduce((loosest, limit) =>
    limit.max > loosest.max ? limit : loosest,
  );
};

/** The loosest limit of the matched entries, or null when any of them leaves it open. */
const sizeLimit = (entries: ExportEntry[], key: SizeKey) => {
  const limits = entries.map((entry) => entry[key]);
  return limits.every((limit) => limit !== undefined)
    ? Math.max(...limits)
    : null;
};

/** The loosest line limit of the matched entries, or null when any of them leaves it open. */
const linesPerFunctionLimit = (entries: ExportEntry[]) => {
  const limits = entries.map((entry) =>
    entry.maxLinesPerFunction === undefined
      ? undefined
      : normalizeLineLimit(entry.maxLinesPerFunction),
  );
  if (limits.some((limit) => limit === undefined)) return null;
  return (limits as LineLimitOptions[]).reduce((loosest, limit) =>
    limit.max > loosest.max ? limit : loosest,
  );
};

/** The loosest complexity limit of the matched entries, or null when any of them leaves it open. */
const complexityLimit = (entries: ExportEntry[]) => {
  const limits = entries.map((entry) =>
    entry.complexity === undefined
      ? undefined
      : normalizeComplexityLimit(entry.complexity),
  );
  if (limits.some((limit) => limit === undefined)) return null;
  return (limits as ReturnType<typeof normalizeComplexityLimit>[]).reduce(
    (loosest, limit) => (limit.max > loosest.max ? limit : loosest),
  );
};

/** The 1-based line of an offset in the file. */
const lineOfIndex = (source: SourceLines, index: number) => {
  let low = 0;
  let high = source.lineStarts.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if ((source.lineStarts[middle] ?? 0) <= index) low = middle;
    else high = middle - 1;
  }
  return low + 1;
};

const checkFunctionLines = (
  options: FileContractOptions,
  report: Report,
  source: SourceLines,
  {
    fn,
    limit,
    name,
  }: { fn: FunctionNode; limit: LineLimitOptions; name: string | undefined },
) => {
  const lines = countedLines(
    source,
    [lineOfIndex(source, fn.range[0]), lineOfIndex(source, fn.range[1])],
    limit,
  ).length;
  if (lines <= limit.max) return;
  report(
    fn,
    messagesFor(options.locale).tooManyFunctionLines(
      options.role,
      name,
      lines,
      limit.max,
    ),
  );
};

/** Limits every function in the file, except exported functions whose entry sets its own limit. */
const checkEveryFunctionLines = (
  options: FileContractOptions,
  report: Report,
  program: ESTree.Program,
  { linesChecked, source }: Pick<FileScope, "linesChecked" | "source">,
) => {
  if (options.maxLinesPerFunction === undefined) return;
  const limit = normalizeLineLimit(options.maxLinesPerFunction);
  for (const node of descendants(program)) {
    if (!isFunction(node) || linesChecked.has(node)) continue;
    checkFunctionLines(options, report, source, {
      fn: node,
      limit,
      name: functionName(node),
    });
  }
};

const checkCognitive = (
  options: FileContractOptions,
  report: Report,
  { fn, max, score }: { fn: FunctionNode; max: number; score: number },
) => {
  if (score <= max) return;
  report(
    fn,
    messagesFor(options.locale).tooCognitivelyComplex(
      options.role,
      functionName(fn),
      score,
      max,
    ),
  );
};

/** Limits the cognitive complexity of every function in the file, except exported functions whose entry sets its own limit. */
const checkEveryFunctionCognitive = (
  options: FileContractOptions,
  report: Report,
  program: ESTree.Program,
  { cognitive }: Pick<FileScope, "cognitive">,
) => {
  if (options.cognitiveComplexity === undefined) return;
  const { max, variant } = normalizeCognitiveLimit(options.cognitiveComplexity);
  for (const node of descendants(program)) {
    if (!isFunction(node) || cognitive.checked.has(node)) continue;
    checkCognitive(options, report, {
      fn: node,
      max,
      score: cognitive.scoreOf(node, variant),
    });
  }
};

const createSizeChecker =
  (options: FileContractOptions, report: Report) =>
  (
    { fn, name }: ExportTarget,
    entries: ExportEntry[],
    {
      cognitive,
      linesChecked,
      localTypes: locals,
      source,
    }: Pick<FileScope, "cognitive" | "linesChecked" | "localTypes" | "source">,
  ) => {
    if (!fn) return;
    const messages = messagesFor(options.locale);
    const cognitiveMax = cognitiveLimit(entries);
    if (cognitiveMax !== null) {
      cognitive.checked.add(fn);
      checkCognitive(options, report, {
        fn,
        max: cognitiveMax.max,
        score: cognitive.scoreOf(fn, cognitiveMax.variant),
      });
    }
    const complexity = complexityLimit(entries);
    if (complexity !== null) {
      const count = cyclomaticComplexity(fn, complexity.variant);
      if (count > complexity.max) {
        report(
          fn,
          messages.tooComplex(options.role, name, count, complexity.max),
        );
      }
    }
    const lineLimit = linesPerFunctionLimit(entries);
    if (lineLimit !== null) {
      linesChecked.add(fn);
      checkFunctionLines(options, report, source, {
        fn,
        limit: lineLimit,
        name,
      });
    }
    const maxParams = sizeLimit(entries, "maxParamProperties");
    if (maxParams !== null) {
      paramPropertyCounts(fn, locals).forEach(({ count, node }, index) => {
        if (count <= maxParams) return;
        report(
          node,
          messages.tooManyParamProperties(
            name,
            index + 1,
            count,
            maxParams,
            options.role,
          ),
        );
      });
    }
    const maxReturns = sizeLimit(entries, "maxReturnProperties");
    if (maxReturns === null) return;
    for (const { count, node } of returnPropertyCounts(fn, locals)) {
      if (count <= maxReturns) continue;
      report(
        node,
        messages.tooManyReturnProperties(name, count, maxReturns, options.role),
      );
    }
  };

const createExportChecker = (
  options: FileContractOptions,
  {
    allowedExports,
    entries: allowedEntries,
  }: { allowedExports: string; entries: ExportEntry[] },
  report: Report,
  textOf: TextOf,
) => {
  const exports = allowedEntries.map((entry) => ({
    definition: entry.definition ? typePatternToRegExp(entry.definition) : null,
    entry,
    pattern: entry.name ? globToRegExp(entry.name) : null,
  }));
  const checkParams = createParamChecker(options, report);
  const checkReturnFunctions = createReturnFunctionChecker(options, report);
  const checkProps = createPropChecker(options, report);
  const checkSize = createSizeChecker(options, report);

  return (target: ExportTarget, scope: FileScope) => {
    const { definition, kind, name, node } = target;
    const definitionText = definition ? textOf(definition) : undefined;
    const matched = exports.filter(
      ({ definition: definitionPattern, entry, pattern }) =>
        entry.kind === kind &&
        (pattern === null || pattern.test(name)) &&
        matchesDefinition(definitionPattern, definitionText),
    );
    if (matched.length === 0) {
      report(
        node,
        messagesFor(options.locale).exportNotAllowed(
          options.role,
          target,
          allowedExports,
        ),
      );
      return;
    }
    const entries = matched.map(({ entry }) => entry);
    checkSignature(target, entries, {
      messages: messagesFor(options.locale),
      report,
      role: options.role,
      textOf,
    });
    checkSize(target, entries, scope);
    checkProps(
      target,
      {
        functionPatterns: functionNamePatterns(entries, "propFunctions"),
        values: propValuesOf(entries),
      },
      scope.propMembersOf,
    );
    const returnPatterns = functionNamePatterns(entries, "returnFunctions");
    if (returnPatterns !== null) {
      checkReturnFunctions(
        target,
        returnPatterns,
        scope.functionNames,
        scope.isFunctionHook,
      );
    }
    if (entries.some((entry) => entry.params === undefined)) return;
    checkParams(
      target,
      entries.flatMap((entry) => entry.params ?? []),
      scope.types,
      optionsParamLimit(entries),
    );
  };
};

type ContractGroups = { exports: ExportGroups; imports: ImportGroups };

const createChecker = (
  options: FileContractOptions,
  groups: ContractGroups,
  report: Report,
  textOf: TextOf,
  inherited?: Inherited,
) => {
  const expandedImports = expandImports(
    options.imports ?? [],
    groups.imports,
    options.role,
  );
  const expandedExports = expandExports(
    options.exports ?? [],
    groups.exports,
    options.role,
  );
  const imports = expandedImports.entries.map((entry) => ({
    entry,
    excluded: (entry.not ?? []).map(globToRegExp),
    names: entry.names?.map(globToRegExp) ?? null,
    pattern: globToRegExp(entry.from),
  }));
  const matchesDeclaration = createDeclarationMatcher(
    options.declarations ?? [],
  );
  const sideEffects = new Set(options.sideEffects ?? []);
  const messages = messagesFor(options.locale);
  const { role } = options;

  const {
    allowedDeclarations,
    allowedExports,
    allowedImports,
    allowedStatements,
  } = describeContract(
    options,
    { exports: expandedExports, imports: expandedImports },
    messages,
    inherited,
  );

  const checkValueNames = (
    node: Node,
    source: string,
    valueNames: string[],
    entries: typeof imports,
  ) => {
    if (entries.some(({ names }) => names === null)) return;
    const patterns = entries.flatMap(({ names }) => names ?? []);
    const allowedNames = entries
      .flatMap(({ entry }) => entry.names ?? [])
      .join(", ");
    for (const name of valueNames) {
      if (patterns.some((pattern) => pattern.test(name))) continue;
      report(
        node,
        messages.importNameNotAllowed(role, source, name, allowedNames),
      );
    }
  };

  const checkImport = (
    node: Node,
    source: string,
    valueNames: string[] | null,
  ) => {
    const matched = imports.filter(
      ({ excluded, pattern }) =>
        pattern.test(source) &&
        !excluded.some((exclusion) => exclusion.test(source)),
    );
    if (matched.length === 0) {
      report(node, messages.importNotAllowed(role, source, allowedImports));
      return;
    }
    if (valueNames === null) return;
    const valueEntries = matched.filter(({ entry }) => !entry.typeOnly);
    if (valueEntries.length === 0) {
      report(node, messages.importTypeOnly(role, source));
      return;
    }
    checkValueNames(node, source, valueNames, valueEntries);
  };

  const checkDeclaration = (declared: Declared, scope: FileScope) => {
    if (
      matchesDeclaration(declared, { textOf, usagesOf: scope.renderUsages })
    ) {
      return;
    }
    const { kind, name, node } = declared;
    report(
      node,
      messages.declarationNotAllowed(role, { kind, name }, allowedDeclarations),
    );
  };

  const reportStatement = (node: Node) =>
    report(node, messages.statementNotAllowed(role, allowedStatements));

  return {
    checkDeclaration,
    checkExport: createExportChecker(
      options,
      { allowedExports, entries: expandedExports.entries },
      report,
      textOf,
    ),
    checkImport,
    defaultExport: options.defaultExport ?? false,
    reportStatement,
    sideEffects,
  };
};

type Checker = ReturnType<typeof createChecker>;

type PropMembersResolver = (owner: PropertyOwner) => PropMembers;

type FileScope = {
  /** Cognitive complexity of a function, and the exported functions an entry limits. */
  cognitive: {
    checked: Set<Node>;
    scoreOf: (fn: FunctionNode, variant: CognitiveVariant) => number;
  };
  functionNames: ReadonlySet<string>;
  isFunctionHook: FunctionHookResolver;
  /** Exported functions whose lines an `exports` entry limits. */
  linesChecked: Set<Node>;
  localTypes: LocalTypes;
  locals: ReadonlyMap<string, Declared>;
  propMembersOf: PropMembersResolver;
  /** Where each name in the file is used, as a JSX element or otherwise, collected on first call. */
  renderUsages: () => RenderUsages;
  source: SourceLines;
  types: TypeScope;
};

const checkFileLines = (
  options: FileContractOptions,
  program: ESTree.Program,
  source: SourceLines,
  report: Report,
) => {
  if (options.maxLines === undefined) return;
  const limit = normalizeLineLimit(options.maxLines);
  const lines = countedLines(source, fileLineRange(source), limit);
  const firstExcess = lines[limit.max];
  if (firstExcess === undefined) return;
  report(
    program,
    messagesFor(options.locale).tooManyFileLines(
      options.role,
      lines.length,
      limit.max,
    ),
    [source.lineStarts[firstExcess - 1] ?? 0, program.range[1]],
  );
};

const checkExportedDeclaration = (
  statement: ESTree.ExportNamedDeclaration,
  declaration: Node,
  scope: FileScope,
  checker: Checker,
) => {
  const declared = declaredOf(declaration);
  if (declared === null) {
    checker.reportStatement(statement);
    return;
  }
  for (const item of declared) checker.checkExport(item, scope);
};

const declaredOfSpecifier = (
  statement: ESTree.ExportNamedDeclaration,
  specifier: ESTree.ExportSpecifier,
  locals: FileScope["locals"],
): Pick<Declared, "declarator" | "definition" | "fn" | "kind"> | undefined => {
  const local = statement.source ? undefined : locals.get(localName(specifier));
  if (statement.exportKind === "type" || specifier.exportKind === "type") {
    return { definition: local?.definition, kind: "type" };
  }
  return local;
};

const checkExportNamed = (
  statement: ESTree.ExportNamedDeclaration,
  scope: FileScope,
  checker: Checker,
) => {
  if (statement.declaration) {
    checkExportedDeclaration(statement, statement.declaration, scope, checker);
    return;
  }
  if (statement.source) {
    checker.checkImport(
      statement,
      statement.source.value,
      reexportedValueNames(statement),
    );
  }
  for (const specifier of statement.specifiers) {
    const declared = declaredOfSpecifier(statement, specifier, scope.locals);
    if (declared === undefined) {
      checker.reportStatement(specifier);
      continue;
    }
    checker.checkExport(
      {
        declarator: declared.declarator,
        definition: declared.definition,
        fn: declared.fn,
        kind: declared.kind,
        localName: localName(specifier),
        name: exportedName(specifier),
        node: specifier,
      },
      scope,
    );
  }
};

const checkExportDefault = (
  statement: ESTree.ExportDefaultDeclaration,
  checker: Checker,
) => {
  if (checker.defaultExport && statement.declaration.type === "Identifier") {
    return;
  }
  checker.reportStatement(statement);
};

/**
 * The first call of a method chain, such as `a()` in `a().b().c()`, so a
 * builder that starts with an allowed call counts as that call.
 */
const chainRootCallOf = (
  expression: ESTree.CallExpression,
): ESTree.CallExpression => {
  const { callee } = expression;
  return callee.type === "MemberExpression" &&
    callee.object.type === "CallExpression"
    ? chainRootCallOf(callee.object)
    : expression;
};

const checkExpressionStatement = (
  statement: ESTree.ExpressionStatement,
  checker: Checker,
) => {
  const { expression } = statement;
  const callee =
    expression.type === "CallExpression"
      ? calleeText(chainRootCallOf(expression).callee)
      : null;
  if (callee === null || !checker.sideEffects.has(callee)) {
    checker.reportStatement(statement);
  }
};

const checkStatement = (
  statement: Node,
  scope: FileScope,
  checker: Checker,
) => {
  switch (statement.type) {
    case "ImportDeclaration":
      checker.checkImport(
        statement,
        statement.source.value,
        valueImportNames(statement),
      );
      return;
    case "ExportNamedDeclaration":
      checkExportNamed(statement, scope, checker);
      return;
    case "ExportDefaultDeclaration":
      checkExportDefault(statement, checker);
      return;
    case "ExpressionStatement":
      checkExpressionStatement(statement, checker);
      return;
    default: {
      const declared = declaredOf(statement);
      if (declared === null) {
        checker.reportStatement(statement);
        return;
      }
      for (const item of declared) checker.checkDeclaration(item, scope);
    }
  }
};

const collectLocalDeclarations = (program: ESTree.Program) =>
  new Map(
    program.body.flatMap((statement) => {
      const target =
        statement.type === "ExportNamedDeclaration"
          ? statement.declaration
          : statement;
      return (target ? (declaredOf(target) ?? []) : []).map(
        (declared): [string, Declared] => [declared.name, declared],
      );
    }),
  );

const collectTypeAliases = (locals: FileScope["locals"]) =>
  new Map(
    [...locals.values()].flatMap(({ definition, name }): [string, Node][] =>
      definition ? [[name, definition]] : [],
    ),
  );

const collectFunctionNames = (locals: FileScope["locals"]) =>
  new Set([...locals.values()].flatMap(({ fn, name }) => (fn ? [name] : [])));

const EXPORT_ENTRY_PROPERTIES = {
  annotation: PATTERNS_SCHEMA,
  asConst: { type: "boolean" },
  call: PATTERNS_SCHEMA,
  cognitiveComplexity: COGNITIVE_LIMIT_SCHEMA,
  complexity: COMPLEXITY_LIMIT_SCHEMA,
  definition: { type: "string" },
  kind: DECLARATION_KIND_SCHEMA,
  maxLinesPerFunction: LINE_LIMIT_SCHEMA,
  maxParamProperties: { minimum: 0, type: "integer" },
  maxReturnProperties: { minimum: 0, type: "integer" },
  name: { type: "string" },
  optionsParam: {
    additionalProperties: false,
    properties: {
      maxProperties: { minimum: 1, type: "integer" },
    },
    required: ["maxProperties"],
    type: "object",
  },
  params: PARAM_TYPES_SCHEMA,
  paramTypes: PATTERNS_SCHEMA,
  propFunctions: PATTERNS_SCHEMA,
  propValues: {
    additionalProperties: false,
    properties: {
      arrays: { type: "boolean" },
      named: { additionalProperties: PATTERNS_SCHEMA, type: "object" },
      slots: PATTERNS_SCHEMA,
      types: PATTERNS_SCHEMA,
      typesFrom: PARAM_TYPES_SCHEMA,
      unresolved: { enum: ["ignore", "report"], type: "string" },
    },
    type: "object",
  },
  returnFunctions: PATTERNS_SCHEMA,
  returns: PATTERNS_SCHEMA,
  satisfies: PATTERNS_SCHEMA,
} as const;

/** Keys an `exports` entry may have, also the keys an entry of an export group may have. */
const EXPORT_ENTRY_KEYS: ReadonlySet<string> = new Set(
  Object.keys(EXPORT_ENTRY_PROPERTIES),
);

/**
 * Declares an allowlist of what a file may contain and reports everything else.
 * It covers imported modules, exported declarations, top-level declarations and side-effect calls.
 * Modules are allowed by the `from` glob, minus those matching a `not` glob.
 * Exported types can be restricted by a glob on the type alias definition.
 * Exported functions can be restricted by the modules and type names their parameter types derive from.
 * The names of function-valued properties of objects returned by exported functions can be restricted by glob.
 * The names of function-typed props of exported components and properties of exported types can be restricted by glob.
 * The types of those props and properties can be restricted to primitives, their arrays and functions.
 * Exported functions can be limited in how many properties their object parameters and returned objects have, in their lines and in their cyclomatic and cognitive complexity.
 * The file can be limited in its lines, and the functions in it in their lines and cognitive complexity.
 */
export const fileContract = defineRule({
  create: (context) => {
    const [rawOptions] = context.options as [FileContractOptions?];
    if (!rawOptions) return {};
    const locale = resolveLocale(rawOptions.locale, context.settings);
    const roles = resolveRoles(context.settings);
    const extended = applyRole(rawOptions, roles);
    const options = {
      ...extended,
      locale,
      role:
        extended.extends === undefined
          ? extended.role
          : messagesFor(locale).roleExtending(extended.role, extended.extends),
    };
    const report: Report = (node, message, range) =>
      context.report(
        range
          ? {
              loc: {
                end: context.sourceCode.getLocFromIndex(range[1]),
                start: context.sourceCode.getLocFromIndex(range[0]),
              },
              message,
            }
          : { message, node },
      );
    const checker = createChecker(
      options,
      {
        exports: resolveExportGroups(context.settings, EXPORT_ENTRY_KEYS),
        imports: resolveImportGroups(context.settings),
      },
      report,
      (node) => context.sourceCode.getText(node),
      inheritedOf(rawOptions, roles),
    );
    return {
      Program: (program) => {
        const locals = collectLocalDeclarations(program);
        const source = sourceLinesOf(
          context.sourceCode.text,
          context.sourceCode.getAllComments(),
        );
        checkFileLines(options, program, source, report);
        let biomeScores: ReadonlyMap<FunctionNode, number> | undefined;
        let renderUsages: RenderUsages | undefined;
        const scope = {
          cognitive: {
            checked: new Set<Node>(),
            scoreOf: (fn: FunctionNode, variant: CognitiveVariant) => {
              const { visitorKeys } = context.sourceCode;
              if (variant === "sonar") {
                return cognitiveComplexity(fn, visitorKeys);
              }
              biomeScores ??= biomeCognitiveComplexities(program, {
                isParenthesized: (node) =>
                  context.sourceCode.getTokenBefore(node)?.value === "(" &&
                  context.sourceCode.getTokenAfter(node)?.value === ")",
                visitorKeys,
              });
              return biomeScores.get(fn) ?? 0;
            },
          },
          functionNames: collectFunctionNames(locals),
          isFunctionHook: createHookReturnResolver(
            context.filename,
            context.sourceCode.text,
          ),
          linesChecked: new Set<Node>(),
          localTypes: collectLocalTypes(program),
          locals,
          propMembersOf: createPropMembersResolver(
            context.filename,
            context.sourceCode.text,
          ),
          renderUsages: () => {
            renderUsages ??= collectRenderUsages(program);
            return renderUsages;
          },
          source,
          types: {
            aliases: collectTypeAliases(locals),
            importedTypes: collectImportedTypes(program),
          },
        };
        for (const statement of program.body) {
          checkStatement(statement, scope, checker);
        }
        checkEveryFunctionLines(options, report, program, scope);
        checkEveryFunctionCognitive(options, report, program, scope);
      },
    };
  },
  meta: {
    docs: {
      description:
        "Declare per file role an allowlist of what a file may import, export and declare",
      url: "https://github.com/ksugawara61/eslint-plugin-file-contract#file-contract",
    },
    schema: [
      {
        additionalProperties: false,
        properties: {
          cognitiveComplexity: COGNITIVE_LIMIT_SCHEMA,
          declarations: { items: DECLARATION_SCHEMA, type: "array" },
          defaultExport: { type: "boolean" },
          exports: {
            items: {
              additionalProperties: false,
              anyOf: [{ required: ["kind"] }, { required: ["group"] }],
              properties: {
                ...EXPORT_ENTRY_PROPERTIES,
                group: { type: "string" },
              },
              type: "object",
            },
            type: "array",
          },
          extends: { type: "string" },
          imports: {
            items: {
              additionalProperties: false,
              oneOf: [{ required: ["from"] }, { required: ["group"] }],
              properties: {
                from: { type: "string" },
                group: { type: "string" },
                names: { items: { type: "string" }, type: "array" },
                not: { items: { type: "string" }, type: "array" },
                typeOnly: { type: "boolean" },
              },
              type: "object",
            },
            type: "array",
          },
          locale: LOCALE_SCHEMA,
          maxLines: LINE_LIMIT_SCHEMA,
          maxLinesPerFunction: LINE_LIMIT_SCHEMA,
          role: { type: "string" },
          sideEffects: { items: { type: "string" }, type: "array" },
        },
        required: ["role"],
        type: "object",
      },
    ],
    type: "problem",
  },
});
