import * as PhpParser from "php-parser";

export type FoundClass = {
	name: string | null;
	node: any;
};

export type FoundConstructor = {
	methodNode: any;
};

export type FoundProperty = {
	name: string;
	propertyNode: any;
	loc?: any; // location information from AST
};

export function makeEmptyConstructorAst(): FoundConstructor {
	return {
		methodNode: {
			kind: "method",
			name: { kind: "identifier", name: "__construct" },
			arguments: [],
			body: {
				kind: "block",
				children: [],
			},
			visibility: "public",
			isStatic: false,
			isAbstract: false,
			isFinal: false,
		}
	};
}

export function findClassProperties(cls: FoundClass): FoundProperty[] {
	if (!cls?.node?.body || !Array.isArray(cls.node.body)) {
		return [];
	}

	const props: FoundProperty[] = [];
	for (const item of cls.node.body) {
		if (item.kind === "propertystatement") {
			for (const p of item.properties) {
				props.push({
					name: getName(p.name) ?? "",
					propertyNode: p,
					loc: p.loc || item.loc, // сохраняем позиционную информацию
				});
			}
		}
	}

	return props;
}

export function addAssignmentToConstructor(
	ctor: FoundConstructor,
	propName: string,
	valueExpr: any
): void {
	const assignNode = {
	kind: "expressionstatement",
		expression: {
			kind: "assign",
			operator: "=",
			left: {
			kind: "propertylookup",
			what: {
				kind: "variable",
				name: "this",
			},
			offset: {
				kind: "identifier",
				name: propName,
			},
			},
			right: valueExpr,
		},
	};

	if (!ctor.methodNode.body) {
		ctor.methodNode.body = { kind: "block", children: [] };
	}
	ctor.methodNode.body.children.push(assignNode);
}


export function findConstructorInClass(cls: FoundClass): FoundConstructor|null {
	if (!cls?.node?.body || !Array.isArray(cls.node.body)) {
		return null;
	}

	const ctor = cls.node.body.find(
		(m: any) => m?.kind === "method" && isConstructorMethod(m)
	);

	return ctor ? { methodNode: ctor } : null;
}

function isConstructorMethod(methodNode: any): boolean {
	const name = getName(methodNode?.name);
	if (!name) {
		return false;
	}
	const lower = name.toLowerCase();
	return lower === "__construct" || lower === "construct";
}


export function findPhpClasses(ast: PhpParser.Program): FoundClass[] {
	const classes: FoundClass[] = [];

	visit(ast, (node: any) => {
		if (node && node.kind === "class") {
			classes.push({
				name: getName(node.name),
				node,
			});
		}
	});

	return classes;
}

function visit(node: any, visitor: (n: any) => void) {
	if (!node || typeof node !== "object") {
		return;
	}
	visitor(node);

	for (const key of Object.keys(node)) {
		const val = (node as any)[key];
		if (Array.isArray(val)) {
			for (const c of val) {
				visit(c, visitor);
			}
		} else if (val && typeof val === "object") {
			visit(val, visitor);
		}
	}
}

export function getName(n: any): string | null {
	if (!n) {
		return null;
	}
	if (typeof n === "string") {
		return n;
	}

	if (typeof n.name === "string") {
		return n.name;
	}

	return null;
}

