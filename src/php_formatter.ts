import { FoundConstructor } from "./php";

export function constructorToString(ctor: FoundConstructor): string {
	const node = ctor.methodNode;

	const mods: string[] = [];
	if (node.isFinal) {
		mods.push("final");
	}
	if (node.isAbstract) {
		mods.push("abstract");
	}
	if (node.visibility) {
		mods.push(node.visibility);
	}
	if (node.isStatic) {
		mods.push("static");
	}

	const name = getName(node.name) ?? "__construct";
	const params = (node.arguments || []).map((arg: any) => {
		const typeStr = arg.type ? typeToString(arg.type) + " " : "";
		const byRef = arg.byref ? "&" : "";
		const variadic = arg.variadic ? "..." : "";
		const def = arg.value ? " = " + exprToString(arg.value) : "";
		return `${typeStr}${byRef}${variadic}$${getName(arg.name)}${def}`;
	}).join(", ");

	const body = node.body?.children
		? node.body.children.map((s: any) => stmtToString(s)).join("\n    ")
		: "";
	const modsStr = mods.join(" ");

	return `${modsStr ? modsStr + " " : ""}function ${name}(${params}) {\n    ${body}\n}`;
}

function typeToString(t: any): string {
	if (!t) return "";
	switch (t.kind) {
		case "nullabletype": return "?" + typeToString(t.what);
		case "uniontype": return t.types.map(typeToString).join("|");
		case "intersectiontype": return t.types.map(typeToString).join("&");
		case "identifier": return t.name;
		case "name": return qualifiedNameToString(t);
		default: return "";
	}
}

function qualifiedNameToString(n: any): string {
	// php-parser 'name' -> { name: 'App\\Util\\Foo' }
	if (!n) {
		return "";
	}
	return n.name ?? String(n);
}

function getName(n: any): string | null {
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

function exprToString(e: any): string {
	if (!e) {
	return "";
	}

	switch (e.kind) {
	case "variable": {
		const nm = e.name;
		if (typeof nm === "string") {
			return "$" + nm;
		}
		return "${" + exprToString(nm) + "}";
	}
	case "string":
		return JSON.stringify(e.value);
	case "encapsed":
		return '"' + (e.value || [])
		.map((p: any) => {
			if (typeof p === "string") {
				return p;
			}
			if (p.kind === "string") {
				return p.value;
			}
			return exprToString(p);
		}).join("") + '"';
	case "number": return e.value;
	case "boolean": return e.value ? "true" : "false";
	case "nullkeyword": return "null";

	case "assign": {
		const op = e.operator || "=";
		return `${exprToString(e.left)} ${op} ${exprToString(e.right)}`;
	}

	case "bin":
		return `${exprToString(e.left)} ${e.type} ${exprToString(e.right)}`;

	case "unary":
		return `${e.type}${exprToString(e.what)}`;

	case "propertylookup":
		return `${exprToString(e.what)}->${memberNameToString(e.offset)}`;
	case "staticlookup":
		return `${nameLikeToString(e.what)}::${memberNameToString(e.offset)}`;
	case "classconstant":
		return `${nameLikeToString(e.class)}::${getName(e.name)}`;

	case "offsetlookup":
		return `${exprToString(e.what)}[${exprToString(e.offset)}]`;

	case "call": {
		const what = exprToString(e.what);
		const args = (e.arguments || []).map(callArgToString).join(", ");
		return `${what}(${args})`;
	}

	case "new": {
		const what = nameLikeToString(e.what);
		const args = (e.arguments || []).map(callArgToString).join(", ");
		return `new ${what}(${args})`;
	}

	case "array": {
		const items = (e.items || []).map((it: any) => {
			if (it.kind === "entry") {
				const key = it.key ? exprToString(it.key) + " => " : "";
				return key + exprToString(it.value);
			}
			if (it.kind === "spread") {
				return "..." + exprToString(it.what);
			}
			return exprToString(it);
		});
		return "[" + items.join(", ") + "]";
	}

	case "parentreference": return "parent";
	case "selfreference": return "self";
	case "staticreference": return "static";

	case "identifier": return e.name;
	case "name": return qualifiedNameToString(e);

	case "expressionstatement":
		// If the expressionstatement contains an assign, extract just the right part
		// to avoid double assignment when this is used as a value expression
		if (e.expression && e.expression.kind === "assign") {
			return exprToString(e.expression.right);
		}
		return exprToString(e.expression);

	default:
		return "/* unsupported:" + e.kind + " */";
	}
}

function callArgToString(a: any): string {
	const prefix = (a.byref ? "&" : "") + (a.variadic ? "..." : "");
	const value = exprToString(a.value ?? a);

	return `${prefix}${value}`;
}

function nameLikeToString(n: any): string {
	if (!n) {
		return "";
	}
	if (typeof n === "string") {
		return n;
	}
	if (n.kind === "name") {
		return qualifiedNameToString(n);
	}
	if (n.kind === "identifier") {
		return n.name;
	}
	return exprToString(n);
}

function memberNameToString(n: any): string {
	if (!n) {
		return "";
	}
	if (typeof n === "string") {
		return n;
	}
	if (n.kind === "identifier") {
		return n.name;
	}
	if (n.kind === "variable") {
		return exprToString(n);
	}
	if (n.kind === "string") {
		return n.value;
	}
	return exprToString(n);
}

function stmtToString(s: any): string {
	if (!s) {
		return "";
	}

	switch (s.kind) {
		case "expressionstatement":
		return exprToString(s.expression) + ";";
		case "return":
		return s.expr ? `return ${exprToString(s.expr)};` : "return;";
		case "if": {
		const cond = exprToString(s.test);
		const thenBody = blockToString(s.body);
		const elsePart = s.alternate
			? (s.alternate.kind === "if"
				? " else " + stmtToString(s.alternate)
				: " else " + blockToString(s.alternate))
			: "";
		return `if (${cond}) ${thenBody}${elsePart}`;
		}
		case "foreach": {
			const src = exprToString(s.source);
			const key = s.key ? exprToString(s.key) + " => " : "";
			const val = exprToString(s.value);
			const body = blockToString(s.body);
			return `foreach (${src} as ${key}${val}) ${body}`;
		}
		case "for": {
			const init = (s.init || []).map(exprToString).join(", ");
			const test = (s.test || []).map(exprToString).join(", ");
			const incr = (s.increment || []).map(exprToString).join(", ");
			const body = blockToString(s.body);
			return `for (${init}; ${test}; ${incr}) ${body}`;
		}
		case "while": {
			const test = exprToString(s.test);
			const body = blockToString(s.body);
			return `while (${test}) ${body}`;
		}
		case "do": {
			const body = blockToString(s.body);
			const test = exprToString(s.test);
			return `do ${body} while (${test});`;
		}
		case "try": {
			const body = blockToString(s.body);
			const catches = (s.catches || []).map((c: any) => {
				const types = (c.what?.types || [c.what]).map(typeToString).join("|");
				const varName = exprToString(c.variable);
				const cb = blockToString(c.body);
				return ` catch (${types} ${varName}) ${cb}`;
			}).join("");
			const finallyPart = s.always ? ` finally ${blockToString(s.always)}` : "";
			return `try ${body}${catches}${finallyPart}`;
		}
		default: return "/* unsupported stmt:" + s.kind + " */";
	}
}

function blockToString(b: any): string {
	const children = b?.children || [];
	if (!Array.isArray(children)) {
		return "{ }";
	}
	const inside = children.map((x: any) => "    " + stmtToString(x)).join("\n");
	return `{\n${inside}\n}`;
}
