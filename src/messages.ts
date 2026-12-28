export type Locale = "en" | "ja";

export const LOCALES: readonly Locale[] = ["en", "ja"];

export type DeclarationKind = "constant" | "errorClass" | "function" | "type";

export type Subject = { kind: DeclarationKind; name: string };

export type SignatureCheck = "annotation" | "call" | "returns" | "satisfies";

export type ImportSourceDescription = {
  from: string;
  names?: string[];
  not?: string[];
  typeOnly?: boolean;
};

/** A named group, with the entries it stands for and the restrictions the import entry adds. */
export type ImportGroupDescription = Omit<ImportSourceDescription, "from"> & {
  group: string;
  members: ImportSourceDescription[];
};

/** An import entry: a glob, or a named group. */
export type ImportDescription =
  | ImportSourceDescription
  | ImportGroupDescription;

export type DeclarationDescription =
  | DeclarationKind
  | {
      annotation?: string[];
      kind: DeclarationKind;
      name?: string;
      renderedIn?: string[];
    };

export type ExportEntryDescription = {
  definition?: string;
  kind: DeclarationKind;
  name?: string;
};

/** An export entry, or a named group with the entries it stands for. */
export type ExportDescription =
  | ExportEntryDescription
  | { group: string; members: ExportEntryDescription[] };

export type ParamTypeDescription = { from: string; names?: string[] };

export type OptionsParamProblem =
  | { kind: "count" }
  | { key: string; kind: "property" }
  | { kind: "shape" };

export type PropValuesDescription = {
  arrays: boolean;
  /** Name globs whose props may also take more types, other than the prop being reported. */
  named: { pattern: string; types: string[] }[];
  slots: string[];
  types: string[];
  typesFrom: ParamTypeDescription[];
};

export type PropDescription = { declaredIn?: string; name: string };

export type PropsTypeDescription = { declaredIn?: string; text: string };

export type Messages = {
  declarationNotAllowed: (
    role: string,
    subject: Subject,
    allowed: string,
  ) => string;
  defaultExportStatement: string;
  describeDeclaration: (entry: DeclarationDescription) => string;
  describeExport: (entry: ExportDescription) => string;
  describeImport: (entry: ImportDescription) => string;
  describeParamType: (entry: ParamTypeDescription) => string;
  exportNotAllowed: (role: string, subject: Subject, allowed: string) => string;
  fileNotAllowed: (scope: string, path: string, allowed: string[]) => string;
  importNameNotAllowed: (
    role: string,
    source: string,
    name: string,
    allowed: string,
  ) => string;
  importNotAllowed: (role: string, source: string, allowed: string) => string;
  importTypeOnly: (role: string, source: string) => string;
  kind: Record<DeclarationKind, string>;
  none: string;
  /** An allowed import or export that comes from the shared role a rule extends. */
  inheritedEntry: (entry: string, base: string) => string;
  /** The role named in messages when it extends a shared role. */
  roleExtending: (role: string, base: string) => string;
  optionsParam: (
    role: string,
    functionName: string,
    position: number,
    problem: OptionsParamProblem,
    maxProperties: number,
  ) => string;
  paramNotDerived: (
    role: string,
    functionName: string,
    position: number,
    allowedTypes: string,
    maxOptionProperties: number | null,
  ) => string;
  paramTypeAnnotation: (
    role: string,
    subject: Subject,
    position: number,
    patterns: string[],
  ) => string;
  propFunctionName: (
    role: string,
    owner: Subject,
    prop: PropDescription,
    patterns: string[],
  ) => string;
  propValue: (
    role: string,
    owner: Subject,
    prop: PropDescription,
    values: PropValuesDescription,
  ) => string;
  propsTypeUnresolved: (
    role: string,
    owner: Subject,
    propsType: PropsTypeDescription,
  ) => string;
  returnFunctionName: (
    role: string,
    functionName: string,
    returnedName: string,
    patterns: string[],
  ) => string;
  notAsConst: (role: string, subject: Subject) => string;
  signature: (
    role: string,
    subject: Subject,
    check: SignatureCheck,
    patterns: string[],
  ) => string;
  statementNotAllowed: (role: string, allowed: string) => string;
  tooCognitivelyComplex: (
    role: string | undefined,
    functionName: string | undefined,
    complexity: number,
    max: number,
  ) => string;
  tooComplex: (
    role: string,
    functionName: string,
    complexity: number,
    max: number,
  ) => string;
  tooManyFileLines: (role: string, count: number, max: number) => string;
  tooManyFiles: (files: string[], max: number, found: string[]) => string;
  tooManyFunctionLines: (
    role: string,
    functionName: string | undefined,
    count: number,
    max: number,
  ) => string;
  tooManyParamProperties: (
    functionName: string | undefined,
    position: number,
    count: number,
    max: number,
    role?: string,
  ) => string;
  tooManyReturnProperties: (
    functionName: string | undefined,
    count: number,
    max: number,
    role?: string,
  ) => string;
};

const alternatives = (patterns: string[]) => patterns.join(" / ");

const EN_KIND: Record<DeclarationKind, string> = {
  constant: "constant",
  errorClass: "error class",
  function: "function",
  type: "type",
};

const EN_SIGNATURE: Record<SignatureCheck, string> = {
  annotation: "type annotation",
  call: "function called by the initializer",
  returns: "return type annotation",
  satisfies: "`satisfies` type of the initializer",
};

const EN_OPTIONS_VALUE =
  "string, number, boolean, a literal, null or undefined, or a union of these";

const enSubject = ({ kind, name }: Subject) => `${EN_KIND[kind]} ${name}`;

const enOrdinal = (position: number) => {
  const suffix =
    position % 100 >= 11 && position % 100 <= 13
      ? "th"
      : (["th", "st", "nd", "rd"][position % 10] ?? "th");
  return `${position}${suffix}`;
};

const enDeclaredIn = ({ declaredIn }: PropDescription) =>
  declaredIn === undefined ? "" : ` (declared in ${declaredIn})`;

const enPropOf = (owner: Subject, prop: PropDescription) =>
  owner.kind === "type"
    ? `property ${prop.name}${enDeclaredIn(prop)} of type ${owner.name}`
    : `prop ${prop.name}${enDeclaredIn(prop)} of ${enSubject(owner)}`;

const enFunction = (name: string | undefined) =>
  name === undefined ? "an anonymous function" : `function ${name}`;

const capitalize = (text: string) =>
  `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

/** "In role, subject" with a role, and "Subject" without one. */
const enInRole = (role: string | undefined, subject: string) =>
  role === undefined ? capitalize(subject) : `In ${role}, ${subject}`;

const enExportEntry = ({ definition, kind, name }: ExportEntryDescription) => {
  const label = name ? `${EN_KIND[kind]} ${name}` : EN_KIND[kind];
  return definition ? `${label} (defined as ${definition} only)` : label;
};

const enImportSource = ({
  from,
  names,
  not,
  typeOnly,
}: ImportSourceDescription) => {
  const source = not ? `${from} (except ${alternatives(not)})` : from;
  if (typeOnly) return `${source} (types only)`;
  return names ? `${source} (values ${alternatives(names)} only)` : source;
};

const en: Messages = {
  declarationNotAllowed: (role, subject, allowed) =>
    `${role} cannot declare ${enSubject(subject)}. Allowed declarations: ${allowed}.`,
  defaultExportStatement: "export default (identifier only)",
  describeDeclaration: (entry) => {
    if (typeof entry === "string") return EN_KIND[entry];
    const { annotation, kind, name, renderedIn } = entry;
    const label = name ? `${EN_KIND[kind]} ${name}` : EN_KIND[kind];
    const conditions = [
      ...(annotation ? [`annotated ${alternatives(annotation)}`] : []),
      ...(renderedIn
        ? [`rendered only as a child of ${alternatives(renderedIn)}`]
        : []),
    ];
    return conditions.length > 0
      ? `${label} (${conditions.join(", ")})`
      : label;
  },
  describeExport: (entry) => {
    if (!("group" in entry)) return enExportEntry(entry);
    return `${entry.group} (${entry.members.map(enExportEntry).join(", ")})`;
  },
  describeImport: (entry) => {
    if (!("group" in entry)) return enImportSource(entry);
    const { group, members, ...restrictions } = entry;
    const from = `${group} (${members.map(enImportSource).join(", ")})`;
    return enImportSource({ ...restrictions, from });
  },
  describeParamType: ({ from, names }) =>
    names ? `${alternatives(names)} from ${from}` : from,
  exportNotAllowed: (role, subject, allowed) =>
    `${role} cannot export ${enSubject(subject)}. Allowed exports: ${allowed}.`,
  fileNotAllowed: (scope, path, allowed) =>
    `"${path}" is not allowed in ${scope}. Allowed files: ${allowed.join(", ")}.`,
  importNameNotAllowed: (role, source, name, allowed) =>
    `${role} cannot import ${name} from "${source}". Allowed value imports: ${allowed}.`,
  importNotAllowed: (role, source, allowed) =>
    `${role} cannot import "${source}". Allowed imports: ${allowed}.`,
  importTypeOnly: (role, source) =>
    `${role} can only import types from "${source}". Use \`import type\`.`,
  kind: EN_KIND,
  none: "none",
  inheritedEntry: (entry, base) => `${entry} [${base}]`,
  roleExtending: (role, base) => `${role} (extends ${base})`,
  optionsParam: (role, functionName, position, problem, maxProperties) => {
    const options = `the options object (${enOrdinal(position)} parameter) of function ${functionName}`;
    switch (problem.kind) {
      case "count":
        return `In ${role}, ${options} must have at most ${maxProperties} properties.`;
      case "property":
        return `In ${role}, property ${problem.key} of ${options} must be ${EN_OPTIONS_VALUE}.`;
      case "shape":
        return `In ${role}, ${options} must be an object type with only properties.`;
    }
  },
  paramNotDerived: (
    role,
    functionName,
    position,
    allowedTypes,
    maxOptionProperties,
  ) => {
    const optionsHint =
      maxOptionProperties === null
        ? ""
        : ` Only the last parameter, from the 2nd on, may instead be an options object with up to ${maxOptionProperties} properties of primitive types.`;
    return `In ${role}, the ${enOrdinal(position)} parameter of function ${functionName} cannot take this type. Derive parameter types from ${allowedTypes}.${optionsHint}`;
  },
  paramTypeAnnotation: (role, subject, position, patterns) =>
    `In ${role}, the type annotation of the ${enOrdinal(position)} parameter of ${enSubject(subject)} must be ${alternatives(patterns)}.`,
  propFunctionName: (role, owner, prop, patterns) =>
    `In ${role}, the function ${enPropOf(owner, prop)} must be named ${alternatives(patterns)}.`,
  propValue: (
    role,
    owner,
    prop,
    { arrays, named, slots, types, typesFrom },
  ) => {
    const namedHint = named
      .map(
        ({ pattern, types: namedTypes }) =>
          ` Props named ${pattern} may also be ${alternatives(namedTypes)}.`,
      )
      .join("");
    const allowed = [
      "string",
      "number",
      "boolean",
      "a literal",
      "a template literal",
      "null",
      "undefined",
      ...types,
      ...(typesFrom.length > 0
        ? [
            `a type derived from ${alternatives(typesFrom.map(en.describeParamType))} imported in this file`,
          ]
        : []),
    ].join(", ");
    const arraysHint = arrays ? ", an array of these" : "";
    const slotsHint =
      slots.length > 0
        ? ` Props named ${alternatives(slots)} may also be ReactNode / ReactElement / JSX.Element.`
        : "";
    return `In ${role}, the ${enPropOf(owner, prop)} must be ${allowed}, a union of these${arraysHint}, or a function taking only these.${slotsHint}${namedHint}`;
  },
  propsTypeUnresolved: (role, owner, { declaredIn, text }) => {
    const where = declaredIn === undefined ? "" : ` (in ${declaredIn})`;
    const subject =
      owner.kind === "type"
        ? `the properties of type ${owner.name}`
        : `the props of ${enSubject(owner)}`;
    return `In ${role}, ${subject} cannot be checked, because ${text}${where} cannot be followed. Write them in a type alias or an interface in this project.`;
  },
  returnFunctionName: (role, functionName, returnedName, patterns) =>
    `In ${role}, the function ${returnedName} in the object returned by function ${functionName} must be named ${alternatives(patterns)}.`,
  notAsConst: (role, subject) =>
    `In ${role}, the initializer of ${enSubject(subject)} must end with \`as const\` (optionally followed by \`satisfies\`).`,
  signature: (role, subject, check, patterns) =>
    `In ${role}, the ${EN_SIGNATURE[check]} of ${enSubject(subject)} must be ${alternatives(patterns)}.`,
  statementNotAllowed: (role, allowed) =>
    `This statement is not allowed at the top level of ${role}. Allowed statements: ${allowed}.`,
  tooManyFiles: (files, max, found) =>
    `A directory may hold at most ${max} ${max === 1 ? "file" : "files"} matching ${alternatives(files)}, but this one holds ${found.length}: ${found.join(", ")}.`,
  tooCognitivelyComplex: (role, functionName, complexity, max) =>
    `${enInRole(role, enFunction(functionName))} has a cognitive complexity of ${complexity}, but at most ${max} is allowed. Split the function.`,
  tooComplex: (role, functionName, complexity, max) =>
    `In ${role}, function ${functionName} has a complexity of ${complexity}, but at most ${max} is allowed. Split the function.`,
  tooManyFileLines: (role, count, max) =>
    `In ${role}, the file has ${count} lines, but at most ${max} are allowed. Split the file.`,
  tooManyFunctionLines: (role, functionName, count, max) =>
    `In ${role}, ${enFunction(functionName)} has ${count} lines, but at most ${max} are allowed. Split the function.`,
  tooManyParamProperties: (functionName, position, count, max, role) => {
    const subject = `the ${enOrdinal(position)} parameter of ${enFunction(functionName)}`;
    return `${enInRole(role, subject)} has ${count} properties, but at most ${max} are allowed. Split the function or the object.`;
  },
  tooManyReturnProperties: (functionName, count, max, role) =>
    `${enInRole(role, enFunction(functionName))} returns an object with ${count} properties, but at most ${max} are allowed. Split the function or the object.`,
};

const JA_KIND: Record<DeclarationKind, string> = {
  constant: "定数",
  errorClass: "エラークラス",
  function: "関数",
  type: "型",
};

const JA_SIGNATURE: Record<SignatureCheck, string> = {
  annotation: "型注釈",
  call: "初期値で呼び出す関数",
  returns: "戻り値の型注釈",
  satisfies: "初期値の satisfies の型",
};

const JA_OPTIONS_VALUE =
  "string / number / boolean・リテラル・null / undefined と、それらの union";

const jaSubject = ({ kind, name }: Subject) => `${JA_KIND[kind]} ${name}`;

const jaDeclaredIn = ({ declaredIn }: PropDescription) =>
  declaredIn === undefined ? "" : `（${declaredIn} で宣言）`;

const jaPropOf = (owner: Subject) =>
  owner.kind === "type" ? " のプロパティ" : " の props ";

const jaOptionsProblem = (
  problem: OptionsParamProblem,
  maxProperties: number,
) => {
  switch (problem.kind) {
    case "count":
      return `のプロパティを ${maxProperties} 個までにしてください。`;
    case "property":
      return `のプロパティ ${problem.key} の型を ${JA_OPTIONS_VALUE} にしてください。`;
    case "shape":
      return "の型を、プロパティだけのオブジェクト型にしてください。";
  }
};

const jaFunction = (name: string | undefined) =>
  name === undefined ? "無名関数" : `関数 ${name} `;

const jaInRole = (role: string | undefined) =>
  role === undefined ? "" : `${role} では`;

const jaExportEntry = ({ definition, kind, name }: ExportEntryDescription) => {
  const label = name ? `${JA_KIND[kind]} ${name}` : JA_KIND[kind];
  return definition ? `${label}（定義は ${definition} のみ）` : label;
};

const jaImportSource = ({
  from,
  names,
  not,
  typeOnly,
}: ImportSourceDescription) => {
  const source = not ? `${from}（${alternatives(not)} を除く）` : from;
  if (typeOnly) return `${source}（型のみ）`;
  return names ? `${source}（値は ${alternatives(names)} のみ）` : source;
};

const ja: Messages = {
  declarationNotAllowed: (role, subject, allowed) =>
    `${role} では${jaSubject(subject)} を宣言できません。宣言できるのは ${allowed} です。`,
  defaultExportStatement: "export default（識別子のみ）",
  describeDeclaration: (entry) => {
    if (typeof entry === "string") return JA_KIND[entry];
    const { annotation, kind, name, renderedIn } = entry;
    const label = name ? `${JA_KIND[kind]} ${name}` : JA_KIND[kind];
    const conditions = [
      ...(annotation ? [`型注釈 ${alternatives(annotation)}`] : []),
      ...(renderedIn ? [`${alternatives(renderedIn)} の子としてだけ描画`] : []),
    ];
    return conditions.length > 0
      ? `${label}（${conditions.join("、")}）`
      : label;
  },
  describeExport: (entry) => {
    if (!("group" in entry)) return jaExportEntry(entry);
    return `${entry.group}（${entry.members.map(jaExportEntry).join(", ")}）`;
  },
  describeImport: (entry) => {
    if (!("group" in entry)) return jaImportSource(entry);
    const { group, members, ...restrictions } = entry;
    const from = `${group}（${members.map(jaImportSource).join(", ")}）`;
    return jaImportSource({ ...restrictions, from });
  },
  describeParamType: ({ from, names }) =>
    names ? `${from} の ${alternatives(names)}` : from,
  exportNotAllowed: (role, subject, allowed) =>
    `${role} では${jaSubject(subject)} を export できません。export できるのは ${allowed} です。`,
  fileNotAllowed: (scope, path, allowed) =>
    `${scope} に "${path}" は置けません。置けるのは ${allowed.join(", ")} だけです。`,
  importNameNotAllowed: (role, source, name, allowed) =>
    `${role} では "${source}" から ${name} を import できません。値で import できるのは ${allowed} です。`,
  importNotAllowed: (role, source, allowed) =>
    `${role} では "${source}" を import できません。import できるのは ${allowed} です。`,
  importTypeOnly: (role, source) =>
    `${role} では "${source}" から型しか import できません。\`import type\` にしてください。`,
  kind: JA_KIND,
  none: "なし",
  inheritedEntry: (entry, base) => `${entry}［${base}］`,
  roleExtending: (role, base) => `${role}（${base} を継承）`,
  optionsParam: (role, functionName, position, problem, maxProperties) =>
    `${role} では関数 ${functionName} の第 ${position} 引数（options）${jaOptionsProblem(problem, maxProperties)}`,
  paramNotDerived: (
    role,
    functionName,
    position,
    allowedTypes,
    maxOptionProperties,
  ) => {
    const optionsHint =
      maxOptionProperties === null
        ? ""
        : `第 2 引数以降の最後の引数だけは、プリミティブ型のプロパティを ${maxOptionProperties} 個までもつオブジェクト型（options）にもできます。`;
    return `${role} では関数 ${functionName} の第 ${position} 引数にこの型を受け取れません。引数の型は ${allowedTypes} から導いてください。${optionsHint}`;
  },
  paramTypeAnnotation: (role, subject, position, patterns) =>
    `${role} では${jaSubject(subject)} の第 ${position} 引数の型注釈を ${alternatives(patterns)} にしてください。`,
  propFunctionName: (role, owner, prop, patterns) =>
    `${role} では${jaSubject(owner)}${jaPropOf(owner)}の関数 ${prop.name}${jaDeclaredIn(prop)} の名前を ${alternatives(patterns)} にしてください。`,
  propValue: (
    role,
    owner,
    prop,
    { arrays, named, slots, types, typesFrom },
  ) => {
    const namedHint = named
      .map(
        ({ pattern, types: namedTypes }) =>
          `名前が ${pattern} の props は ${alternatives(namedTypes)} も受け取れます。`,
      )
      .join("");
    const typesHint = types.length > 0 ? `・${alternatives(types)}` : "";
    const typesFromHint =
      typesFrom.length > 0
        ? `・このファイルで import した ${alternatives(typesFrom.map(ja.describeParamType))} から作った型`
        : "";
    const arraysHint = arrays ? "・その配列" : " ";
    const slotsHint =
      slots.length > 0
        ? `名前が ${alternatives(slots)} の props は ReactNode / ReactElement / JSX.Element も受け取れます。`
        : "";
    return `${role} では${jaSubject(owner)}${jaPropOf(owner)}の ${prop.name}${jaDeclaredIn(prop)} の型を string / number / boolean・リテラル・テンプレートリテラル・null / undefined${typesHint}${typesFromHint} と、それらの union${arraysHint}にしてください。関数は引数をその型にしてください。${slotsHint}${namedHint}`;
  },
  propsTypeUnresolved: (role, owner, { declaredIn, text }) => {
    const where = declaredIn === undefined ? "" : `（${declaredIn} 内）`;
    const subject =
      owner.kind === "type"
        ? `型 ${owner.name} のプロパティ`
        : `${jaSubject(owner)} の props `;
    return `${role} では ${text}${where} を辿れないため、${subject}を検査できません。このプロジェクトの型エイリアスか interface に書いてください。`;
  },
  returnFunctionName: (role, functionName, returnedName, patterns) =>
    `${role} では関数 ${functionName} が返すオブジェクトの関数 ${returnedName} の名前を ${alternatives(patterns)} にしてください。`,
  notAsConst: (role, subject) =>
    `${role} では${jaSubject(subject)} の初期値に as const を付けてください（後ろに satisfies を続けられます）。`,
  signature: (role, subject, check, patterns) =>
    `${role} では${jaSubject(subject)} の${JA_SIGNATURE[check]}を ${alternatives(patterns)} にしてください。`,
  statementNotAllowed: (role, allowed) =>
    `${role} のトップレベルにはこの文を書けません。書けるのは ${allowed} です。`,
  tooManyFiles: (files, max, found) =>
    `1 つのディレクトリに置ける ${alternatives(files)} は ${max} 個までですが、${found.length} 個あります: ${found.join(", ")}。`,
  tooCognitivelyComplex: (role, functionName, complexity, max) =>
    `${jaInRole(role)}${jaFunction(functionName)}の認知的複雑度が ${complexity} あります。上限は ${max} です。関数を分割してください。`,
  tooComplex: (role, functionName, complexity, max) =>
    `${role} では関数 ${functionName} の複雑度が ${complexity} あります。上限は ${max} です。関数を分割してください。`,
  tooManyFileLines: (role, count, max) =>
    `${role} のファイルが ${count} 行あります。上限は ${max} 行です。ファイルを分割してください。`,
  tooManyFunctionLines: (role, functionName, count, max) =>
    `${role} では${jaFunction(functionName)}が ${count} 行あります。上限は ${max} 行です。関数を分割してください。`,
  tooManyParamProperties: (functionName, position, count, max, role) =>
    `${jaInRole(role)}${jaFunction(functionName)}の第 ${position} 引数のプロパティが ${count} 個あります。上限は ${max} 個です。関数かオブジェクトを分割してください。`,
  tooManyReturnProperties: (functionName, count, max, role) =>
    `${jaInRole(role)}${jaFunction(functionName)}が返すオブジェクトのプロパティが ${count} 個あります。上限は ${max} 個です。関数かオブジェクトを分割してください。`,
};

const MESSAGES: Record<Locale, Messages> = { en, ja };

export const messagesFor = (locale: Locale | undefined): Messages =>
  MESSAGES[locale ?? "en"];

export const LOCALE_SCHEMA = { enum: [...LOCALES], type: "string" } as const;

const isLocale = (value: unknown): value is Locale =>
  LOCALES.includes(value as Locale);

/**
 * The locale for a rule: its own `locale` option, or else
 * `settings["file-contract"].locale` shared by every rule of the plugin.
 */
export const resolveLocale = (
  optionLocale: Locale | undefined,
  settings: unknown,
): Locale | undefined => {
  if (optionLocale) return optionLocale;
  const shared = (settings as Record<string, unknown> | undefined)?.[
    "file-contract"
  ] as Record<string, unknown> | undefined;
  return isLocale(shared?.locale) ? shared.locale : undefined;
};
